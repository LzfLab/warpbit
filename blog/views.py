from urllib.parse import quote

from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse

from .forms import CommentForm
from .models import Post, Tag

PAGE_SIZE = 5


def post_list(request, tag_slug=None):
    published = Post.objects.filter(status='published')
    posts = published.select_related('author').prefetch_related('tags')
    tag = None
    if tag_slug:
        tag = get_object_or_404(Tag, slug=tag_slug)
        posts = posts.filter(tags=tag)

    query = request.GET.get('q', '').strip()
    if query:
        posts = posts.filter(Q(title__icontains=query) | Q(body__icontains=query))

    paginator = Paginator(posts, PAGE_SIZE)
    page_obj = paginator.get_page(request.GET.get('page'))

    sidebar_tags = (
        Tag.objects.filter(posts__status='published')
        .annotate(post_count=Count('posts'))
        .order_by('-post_count', 'name')
    )
    recent_posts = published.select_related('author')[:5]

    return render(
        request,
        'blog/post_list.html',
        {
            'posts': page_obj,
            'tag': tag,
            'query': query,
            'sidebar_tags': sidebar_tags,
            'recent_posts': recent_posts,
            'total_posts': published.count(),
            'total_tags': sidebar_tags.count(),
        },
    )


def post_detail(request, year, month, day, slug):
    post = get_object_or_404(
        Post,
        status='published',
        slug=slug,
        publish__year=year,
        publish__month=month,
        publish__day=day,
    )
    comments = post.comments.filter(active=True)

    if request.method == 'POST':
        form = CommentForm(request.POST)
        if form.is_valid():
            comment = form.save(commit=False)
            comment.post = post
            comment.save()
            return redirect(post)
    else:
        form = CommentForm()

    return render(
        request,
        'blog/post_detail.html',
        {'post': post, 'comments': comments, 'form': form},
    )


def post_archive(request):
    posts = Post.objects.filter(status='published').select_related('author')
    return render(request, 'blog/post_archive.html', {'posts': posts})


def yugioh(request):
    return render(request, 'blog/yugioh.html')


def gomoku(request):
    return render(request, 'blog/gomoku.html')


def tools(request):
    return render(request, 'blog/tools.html')


def subscribe(request):
    posts = (
        Post.objects.filter(status='published')
        .select_related('author')[:10]
    )
    rss_url = request.build_absolute_uri(reverse('blog:post_feed'))
    atom_url = request.build_absolute_uri(reverse('blog:post_feed_atom'))
    return render(
        request,
        'blog/subscribe.html',
        {
            'posts': posts,
            'rss_url': rss_url,
            'atom_url': atom_url,
            'feedly_url': 'https://feedly.com/i/subscription/feed/' + quote(rss_url, safe=''),
            'inoreader_url': 'https://www.inoreader.com/?add_feed=' + quote(rss_url, safe=''),
        },
    )
