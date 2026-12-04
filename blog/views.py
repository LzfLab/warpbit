from urllib.parse import quote

from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse

from .forms import CommentForm
from .models import Post, Tag

PAGE_SIZE = 5

AI_SOURCE_GROUPS = [
    {
        'title': '官方博客',
        'desc': '一线 AI 实验室与公司的第一手发布。',
        'links': [
            {'name': 'OpenAI', 'url': 'https://openai.com/news/', 'desc': '模型、产品与安全研究动态。', 'tag': '官方'},
            {'name': 'Anthropic', 'url': 'https://www.anthropic.com/news', 'desc': 'Claude 系列模型与研究进展。', 'tag': '官方'},
            {'name': 'Google DeepMind', 'url': 'https://deepmind.google/discover/blog/', 'desc': '前沿研究与模型发布。', 'tag': '官方'},
            {'name': 'Meta AI', 'url': 'https://ai.meta.com/blog/', 'desc': '开源模型与 AI 研究。', 'tag': '官方'},
            {'name': 'Microsoft Research', 'url': 'https://www.microsoft.com/en-us/research/blog/', 'desc': '研究院论文与技术博客。', 'tag': '官方'},
            {'name': 'Hugging Face', 'url': 'https://huggingface.co/blog', 'desc': '开源模型、数据集与工具生态。', 'tag': '社区'},
        ],
    },
    {
        'title': '科技媒体',
        'desc': '关注 AI 行业动态与产品趋势的媒体。',
        'links': [
            {'name': 'The Verge AI', 'url': 'https://www.theverge.com/ai-artificial-intelligence', 'desc': 'AI 产品与行业新闻。', 'tag': '媒体'},
            {'name': 'MIT Technology Review', 'url': 'https://www.technologyreview.com/topic/artificial-intelligence/', 'desc': '深度报道与技术评论。', 'tag': '媒体'},
            {'name': 'The Decoder', 'url': 'https://the-decoder.com/', 'desc': '聚焦 AI 的英文科技媒体。', 'tag': '媒体'},
            {'name': 'VentureBeat AI', 'url': 'https://venturebeat.com/category/ai/', 'desc': '企业级 AI 与创业资讯。', 'tag': '媒体'},
            {'name': 'TechCrunch AI', 'url': 'https://techcrunch.com/category/artificial-intelligence/', 'desc': 'AI 创业与融资动态。', 'tag': '媒体'},
        ],
    },
    {
        'title': '论文与研究',
        'desc': '追踪最新论文与研究成果。',
        'links': [
            {'name': 'arXiv cs.AI', 'url': 'https://arxiv.org/list/cs.AI/recent', 'desc': '人工智能方向最新预印本。', 'tag': '论文'},
            {'name': 'Papers with Code', 'url': 'https://paperswithcode.com/', 'desc': '论文、代码与榜单合集。', 'tag': '论文'},
            {'name': 'Semantic Scholar', 'url': 'https://www.semanticscholar.org/', 'desc': 'AI 驱动的学术文献检索。', 'tag': '学术'},
        ],
    },
    {
        'title': '中文资讯',
        'desc': '中文视角下的 AI 报道与解读。',
        'links': [
            {'name': '机器之心', 'url': 'https://www.jiqizhixin.com/', 'desc': 'AI 技术与产业报道。', 'tag': '中文'},
            {'name': '量子位', 'url': 'https://www.qbitai.com/', 'desc': '前沿 AI 资讯与解读。', 'tag': '中文'},
        ],
    },
]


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


def ai_news(request):
    return render(request, 'blog/ai_news.html', {'groups': AI_SOURCE_GROUPS})
