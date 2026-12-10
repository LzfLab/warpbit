from urllib.parse import quote

from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.http import HttpResponse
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

VPS_PLANS = [
    {
        'provider': '搬瓦工',
        'plan': 'CN2 GIA-E 20G',
        'region': '美国 · 洛杉矶',
        'specs': '2 核 / 1G / 20G SSD / 1T 流量',
        'price': '$49.99 / 季',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://bwh81.net/',
    },
    {
        'provider': 'DMIT',
        'plan': 'LAX Pro CN2 GIA',
        'region': '美国 · 洛杉矶',
        'specs': '2 核 / 2G / 40G SSD / 1T 流量',
        'price': '$36.9 起 / 年',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://www.dmit.io/',
    },
    {
        'provider': 'RackNerd',
        'plan': '1G KVM 特价',
        'region': '美国 · 多机房',
        'specs': '1 核 / 1G / 20G SSD / 1T 流量',
        'price': '$12.99 / 年',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://www.racknerd.com/',
    },
    {
        'provider': 'CloudCone',
        'plan': '1G SSD VPS',
        'region': '美国 · 洛杉矶',
        'specs': '2 核 / 1G / 30G SSD / 2T 流量',
        'price': '$14.99 / 年',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://cloudcone.com/',
    },
    {
        'provider': 'Hetzner',
        'plan': 'CX22',
        'region': '欧洲 · 德国/芬兰',
        'specs': '2 核 / 4G / 40G SSD / 20T 流量',
        'price': '€3.79 / 月',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://www.hetzner.com/',
    },
    {
        'provider': 'Vultr',
        'plan': 'High Frequency 1G',
        'region': '全球 · 多机房',
        'specs': '1 核 / 1G / 32G NVMe / 1T 流量',
        'price': '$6 / 月',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://www.vultr.com/',
    },
    {
        'provider': 'DigitalOcean',
        'plan': 'Basic Droplet',
        'region': '全球 · 多机房',
        'specs': '1 核 / 1G / 25G SSD / 1T 流量',
        'price': '$6 / 月',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://www.digitalocean.com/',
    },
    {
        'provider': 'Linode',
        'plan': 'Nanode 1G',
        'region': '全球 · 多机房',
        'specs': '1 核 / 1G / 25G SSD / 1T 流量',
        'price': '$5 / 月',
        'status': 'in_stock',
        'status_label': '有货',
        'url': 'https://www.linode.com/',
    },
    {
        'provider': 'HostHatch',
        'plan': '2G NVMe',
        'region': '美国 · 洛杉矶',
        'specs': '1 核 / 2G / 20G NVMe / 2T 流量',
        'price': '$25 / 年',
        'status': 'out_of_stock',
        'status_label': '缺货',
        'url': 'https://hosthatch.com/',
    },
    {
        'provider': 'GreenCloud',
        'plan': '1G 洛杉矶',
        'region': '美国 · 洛杉矶',
        'specs': '1 核 / 1G / 15G SSD / 500G 流量',
        'price': '$25 / 年',
        'status': 'out_of_stock',
        'status_label': '缺货',
        'url': 'https://greencloudvps.com/',
    },
    {
        'provider': '搬瓦工',
        'plan': 'The Plan',
        'region': '美国 · 多机房',
        'specs': '2 核 / 2G / 40G SSD / 2T 流量',
        'price': '$99.99 / 年',
        'status': 'out_of_stock',
        'status_label': '缺货',
        'url': 'https://bwh81.net/',
    },
    {
        'provider': 'Oracle Cloud',
        'plan': 'Always Free',
        'region': '全球 · 多区域',
        'specs': '4 核 / 24G / 200G 存储',
        'price': '免费额度',
        'status': 'presale',
        'status_label': '需申请',
        'url': 'https://www.oracle.com/cloud/free/',
    },
    {
        'provider': '阿里云国际',
        'plan': '轻量应用服务器',
        'region': '香港 / 新加坡',
        'specs': '2 核 / 2G / 40G SSD / 1T 流量',
        'price': '¥24 起 / 月',
        'status': 'unknown',
        'status_label': '待确认',
        'url': 'https://www.alibabacloud.com/',
    },
    {
        'provider': '腾讯云国际',
        'plan': 'Lighthouse',
        'region': '香港 / 新加坡',
        'specs': '2 核 / 2G / 40G SSD / 1T 流量',
        'price': '以官网为准',
        'status': 'unknown',
        'status_label': '待确认',
        'url': 'https://www.tencentcloud.com/',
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


def vps_news(request):
    plans = VPS_PLANS
    counts = {'all': len(plans)}
    for key in ('in_stock', 'out_of_stock', 'presale', 'unknown'):
        counts[key] = sum(1 for plan in plans if plan['status'] == key)
    return render(request, 'blog/vps_news.html', {'plans': plans, 'counts': counts})


def snake(request):
    return render(request, 'blog/snake.html')


def tank(request):
    return render(request, 'blog/tank.html')


def privacy(request):
    return render(request, 'blog/privacy.html')


def health(request):
    response = HttpResponse('ok', content_type='text/plain')
    response['Cache-Control'] = 'no-store'
    return response
