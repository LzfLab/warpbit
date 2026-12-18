from django.contrib.auth.models import User
from django.db import models
from django.urls import reverse
from django.utils.translation import get_language


class Tag(models.Model):
    name = models.CharField('名称', max_length=50, unique=True)
    name_en = models.CharField('名称（英文）', max_length=50, blank=True)
    slug = models.SlugField('URL 别名', max_length=50, unique=True, allow_unicode=True)

    class Meta:
        ordering = ('name',)
        verbose_name = '标签'
        verbose_name_plural = '标签'

    def __str__(self):
        return self.name

    @property
    def localized_name(self):
        if get_language() == 'en' and self.name_en:
            return self.name_en
        return self.name

    def get_absolute_url(self):
        return reverse('blog:post_list_by_tag', args=[self.slug])


class Post(models.Model):
    STATUS_CHOICES = (
        ('draft', '草稿'),
        ('published', '已发布'),
    )

    title = models.CharField('标题', max_length=200)
    title_en = models.CharField('标题（英文）', max_length=200, blank=True)
    slug = models.SlugField('URL 别名', max_length=200, unique_for_date='publish')
    author = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='blog_posts',
        verbose_name='作者',
    )
    body = models.TextField('正文')
    body_en = models.TextField('正文（英文）', blank=True)
    tags = models.ManyToManyField(
        Tag,
        blank=True,
        related_name='posts',
        verbose_name='标签',
    )
    publish = models.DateTimeField('发布时间')
    created_at = models.DateTimeField('创建时间', auto_now_add=True)
    updated_at = models.DateTimeField('更新时间', auto_now=True)
    status = models.CharField('状态', max_length=10, choices=STATUS_CHOICES, default='draft')

    class Meta:
        ordering = ('-publish',)
        verbose_name = '文章'
        verbose_name_plural = '文章'

    def __str__(self):
        return self.title

    @property
    def localized_title(self):
        if get_language() == 'en' and self.title_en:
            return self.title_en
        return self.title

    @property
    def localized_body(self):
        if get_language() == 'en' and self.body_en:
            return self.body_en
        return self.body

    def get_absolute_url(self):
        return reverse(
            'blog:post_detail',
            args=[self.publish.year, self.publish.month, self.publish.day, self.slug],
        )


class ReactionScore(models.Model):
    name = models.CharField('昵称', max_length=20, blank=True)
    milliseconds = models.PositiveIntegerField('反应用时（毫秒）')
    created_at = models.DateTimeField('创建时间', auto_now_add=True)

    class Meta:
        ordering = ('milliseconds', 'created_at')
        verbose_name = '反应速度成绩'
        verbose_name_plural = '反应速度成绩'

    def __str__(self):
        return f'{self.name or "匿名玩家"}：{self.milliseconds} ms'


class Comment(models.Model):
    post = models.ForeignKey(
        Post,
        on_delete=models.CASCADE,
        related_name='comments',
        verbose_name='文章',
    )
    name = models.CharField('昵称', max_length=80)
    email = models.EmailField('邮箱')
    body = models.TextField('内容')
    created_at = models.DateTimeField('创建时间', auto_now_add=True)
    active = models.BooleanField('显示', default=True)

    class Meta:
        ordering = ('created_at',)
        verbose_name = '评论'
        verbose_name_plural = '评论'

    def __str__(self):
        return f'{self.name}：《{self.post}》的评论'
