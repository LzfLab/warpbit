from django.contrib import admin
from django.db.models import Count, Q
from django.utils.html import format_html

from .models import Comment, Post, Tag

admin.site.site_header = 'WarpBit 管理后台'
admin.site.site_title = 'WarpBit'
admin.site.index_title = '内容管理'
admin.site.empty_value_display = '—'


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = (
        'title',
        'author',
        'status',
        'publish',
        'comment_count',
        'created_at',
    )
    list_display_links = ('title',)
    list_editable = ('status',)
    list_filter = ('status', 'created_at', 'publish', 'author', 'tags')
    list_select_related = ('author',)
    search_fields = ('title', 'title_en', 'body', 'body_en')
    prepopulated_fields = {'slug': ('title',)}
    autocomplete_fields = ('author',)
    filter_horizontal = ('tags',)
    date_hierarchy = 'publish'
    ordering = ('status', '-publish')
    list_per_page = 20
    readonly_fields = ('created_at', 'updated_at')
    actions = ('make_published', 'make_draft')
    fieldsets = (
        (None, {'fields': ('title', 'title_en', 'slug', 'author', 'status')}),
        ('内容', {'fields': ('body', 'body_en', 'tags')}),
        ('时间', {'fields': ('publish', 'created_at', 'updated_at')}),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(
            comment_total=Count('comments', filter=Q(comments__active=True)),
        )

    @admin.display(description='评论数', ordering='comment_total')
    def comment_count(self, obj):
        return obj.comment_total

    @admin.action(description='发布所选文章')
    def make_published(self, request, queryset):
        updated = queryset.update(status='published')
        self.message_user(request, f'已发布 {updated} 篇文章。')

    @admin.action(description='将所选文章转为草稿')
    def make_draft(self, request, queryset):
        updated = queryset.update(status='draft')
        self.message_user(request, f'已将 {updated} 篇文章转为草稿。')


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    list_display = ('name', 'name_en', 'slug', 'post_count')
    search_fields = ('name', 'name_en', 'slug')
    prepopulated_fields = {'slug': ('name',)}
    list_per_page = 20

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(post_total=Count('posts'))

    @admin.display(description='文章数', ordering='post_total')
    def post_count(self, obj):
        return obj.post_total


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ('name', 'post', 'excerpt', 'created_at', 'active')
    list_display_links = ('name',)
    list_editable = ('active',)
    list_filter = ('active', 'created_at')
    list_select_related = ('post',)
    search_fields = ('name', 'email', 'body', 'post__title')
    autocomplete_fields = ('post',)
    date_hierarchy = 'created_at'
    ordering = ('-created_at',)
    list_per_page = 20
    readonly_fields = ('created_at',)
    actions = ('approve_comments', 'unapprove_comments')

    @admin.display(description='内容')
    def excerpt(self, obj):
        text = obj.body.strip().replace('\n', ' ')
        if len(text) > 40:
            return format_html('{}…', text[:40])
        return text

    @admin.action(description='标记为显示')
    def approve_comments(self, request, queryset):
        updated = queryset.update(active=True)
        self.message_user(request, f'已显示 {updated} 条评论。')

    @admin.action(description='标记为隐藏')
    def unapprove_comments(self, request, queryset):
        updated = queryset.update(active=False)
        self.message_user(request, f'已隐藏 {updated} 条评论。')
