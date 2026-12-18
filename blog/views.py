from urllib.parse import quote

from django.contrib.auth.models import User
from django.core.paginator import Paginator
from django.http import HttpResponse, JsonResponse
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from .forms import CommentForm
from .models import Post, ReactionScore, Tag

PAGE_SIZE = 5

AI_SOURCE_GROUPS = [
    {
        'title': _('官方博客'),
        'desc': _('一线 AI 实验室与公司的第一手发布。'),
        'links': [
            {'name': 'OpenAI', 'url': 'https://openai.com/news/', 'desc': _('模型、产品与安全研究动态。'), 'tag': _('官方')},
            {'name': 'Anthropic', 'url': 'https://www.anthropic.com/news', 'desc': _('Claude 系列模型与研究进展。'), 'tag': _('官方')},
            {'name': 'Google DeepMind', 'url': 'https://deepmind.google/discover/blog/', 'desc': _('前沿研究与模型发布。'), 'tag': _('官方')},
            {'name': 'Meta AI', 'url': 'https://ai.meta.com/blog/', 'desc': _('开源模型与 AI 研究。'), 'tag': _('官方')},
            {'name': 'Microsoft Research', 'url': 'https://www.microsoft.com/en-us/research/blog/', 'desc': _('研究院论文与技术博客。'), 'tag': _('官方')},
            {'name': 'Hugging Face', 'url': 'https://huggingface.co/blog', 'desc': _('开源模型、数据集与工具生态。'), 'tag': _('社区')},
        ],
    },
    {
        'title': _('科技媒体'),
        'desc': _('关注 AI 行业动态与产品趋势的媒体。'),
        'links': [
            {'name': 'The Verge AI', 'url': 'https://www.theverge.com/ai-artificial-intelligence', 'desc': _('AI 产品与行业新闻。'), 'tag': _('媒体')},
            {'name': 'MIT Technology Review', 'url': 'https://www.technologyreview.com/topic/artificial-intelligence/', 'desc': _('深度报道与技术评论。'), 'tag': _('媒体')},
            {'name': 'The Decoder', 'url': 'https://the-decoder.com/', 'desc': _('聚焦 AI 的英文科技媒体。'), 'tag': _('媒体')},
            {'name': 'VentureBeat AI', 'url': 'https://venturebeat.com/category/ai/', 'desc': _('企业级 AI 与创业资讯。'), 'tag': _('媒体')},
            {'name': 'TechCrunch AI', 'url': 'https://techcrunch.com/category/artificial-intelligence/', 'desc': _('AI 创业与融资动态。'), 'tag': _('媒体')},
        ],
    },
    {
        'title': _('论文与研究'),
        'desc': _('追踪最新论文与研究成果。'),
        'links': [
            {'name': 'arXiv cs.AI', 'url': 'https://arxiv.org/list/cs.AI/recent', 'desc': _('人工智能方向最新预印本。'), 'tag': _('论文')},
            {'name': 'Papers with Code', 'url': 'https://paperswithcode.com/', 'desc': _('论文、代码与榜单合集。'), 'tag': _('论文')},
            {'name': 'Semantic Scholar', 'url': 'https://www.semanticscholar.org/', 'desc': _('AI 驱动的学术文献检索。'), 'tag': _('学术')},
        ],
    },
    {
        'title': _('中文资讯'),
        'desc': _('中文视角下的 AI 报道与解读。'),
        'links': [
            {'name': _('机器之心'), 'url': 'https://www.jiqizhixin.com/', 'desc': _('AI 技术与产业报道。'), 'tag': _('中文')},
            {'name': _('量子位'), 'url': 'https://www.qbitai.com/', 'desc': _('前沿 AI 资讯与解读。'), 'tag': _('中文')},
        ],
    },
]

VPS_PLANS = [
    {
        'provider': _('搬瓦工'),
        'plan': 'CN2 GIA-E 20G',
        'region': _('美国 · 洛杉矶'),
        'specs': _('2 核 / 1G / 20G SSD / 1T 流量'),
        'price': _('$49.99 / 季'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://bwh81.net/',
    },
    {
        'provider': 'DMIT',
        'plan': 'LAX Pro CN2 GIA',
        'region': _('美国 · 洛杉矶'),
        'specs': _('2 核 / 2G / 40G SSD / 1T 流量'),
        'price': _('$36.9 起 / 年'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://www.dmit.io/',
    },
    {
        'provider': 'RackNerd',
        'plan': _('1G KVM 特价'),
        'region': _('美国 · 多机房'),
        'specs': _('1 核 / 1G / 20G SSD / 1T 流量'),
        'price': _('$12.99 / 年'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://www.racknerd.com/',
    },
    {
        'provider': 'CloudCone',
        'plan': '1G SSD VPS',
        'region': _('美国 · 洛杉矶'),
        'specs': _('2 核 / 1G / 30G SSD / 2T 流量'),
        'price': _('$14.99 / 年'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://cloudcone.com/',
    },
    {
        'provider': 'Hetzner',
        'plan': 'CX22',
        'region': _('欧洲 · 德国/芬兰'),
        'specs': _('2 核 / 4G / 40G SSD / 20T 流量'),
        'price': _('€3.79 / 月'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://www.hetzner.com/',
    },
    {
        'provider': 'Vultr',
        'plan': 'High Frequency 1G',
        'region': _('全球 · 多机房'),
        'specs': _('1 核 / 1G / 32G NVMe / 1T 流量'),
        'price': _('$6 / 月'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://www.vultr.com/',
    },
    {
        'provider': 'DigitalOcean',
        'plan': 'Basic Droplet',
        'region': _('全球 · 多机房'),
        'specs': _('1 核 / 1G / 25G SSD / 1T 流量'),
        'price': _('$6 / 月'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://www.digitalocean.com/',
    },
    {
        'provider': 'Linode',
        'plan': 'Nanode 1G',
        'region': _('全球 · 多机房'),
        'specs': _('1 核 / 1G / 25G SSD / 1T 流量'),
        'price': _('$5 / 月'),
        'status': 'in_stock',
        'status_label': _('有货'),
        'url': 'https://www.linode.com/',
    },
    {
        'provider': 'HostHatch',
        'plan': '2G NVMe',
        'region': _('美国 · 洛杉矶'),
        'specs': _('1 核 / 2G / 20G NVMe / 2T 流量'),
        'price': _('$25 / 年'),
        'status': 'out_of_stock',
        'status_label': _('缺货'),
        'url': 'https://hosthatch.com/',
    },
    {
        'provider': 'GreenCloud',
        'plan': _('1G 洛杉矶'),
        'region': _('美国 · 洛杉矶'),
        'specs': _('1 核 / 1G / 15G SSD / 500G 流量'),
        'price': _('$25 / 年'),
        'status': 'out_of_stock',
        'status_label': _('缺货'),
        'url': 'https://greencloudvps.com/',
    },
    {
        'provider': _('搬瓦工'),
        'plan': 'The Plan',
        'region': _('美国 · 多机房'),
        'specs': _('2 核 / 2G / 40G SSD / 2T 流量'),
        'price': _('$99.99 / 年'),
        'status': 'out_of_stock',
        'status_label': _('缺货'),
        'url': 'https://bwh81.net/',
    },
    {
        'provider': 'Oracle Cloud',
        'plan': 'Always Free',
        'region': _('全球 · 多区域'),
        'specs': _('4 核 / 24G / 200G 存储'),
        'price': _('免费额度'),
        'status': 'presale',
        'status_label': _('需申请'),
        'url': 'https://www.oracle.com/cloud/free/',
    },
    {
        'provider': _('阿里云国际'),
        'plan': _('轻量应用服务器'),
        'region': _('香港 / 新加坡'),
        'specs': _('2 核 / 2G / 40G SSD / 1T 流量'),
        'price': _('¥24 起 / 月'),
        'status': 'unknown',
        'status_label': _('待确认'),
        'url': 'https://www.alibabacloud.com/',
    },
    {
        'provider': _('腾讯云国际'),
        'plan': 'Lighthouse',
        'region': _('香港 / 新加坡'),
        'specs': _('2 核 / 2G / 40G SSD / 1T 流量'),
        'price': _('以官网为准'),
        'status': 'unknown',
        'status_label': _('待确认'),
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


def reaction_leaderboard(limit=10):
    scores = []
    for index, score in enumerate(ReactionScore.objects.all()[:limit], start=1):
        scores.append({
            'rank': index,
            'name': score.name,
            'milliseconds': score.milliseconds,
            'date': timezone.localtime(score.created_at).strftime('%Y-%m-%d'),
        })
    return scores


def reaction(request):
    if request.method == 'POST':
        name = request.POST.get('name', '').strip()[:20]
        try:
            milliseconds = int(request.POST.get('milliseconds', ''))
        except (TypeError, ValueError):
            milliseconds = 0
        if milliseconds < 1 or milliseconds > 60000:
            return JsonResponse({'ok': False, 'error': 'invalid_time'}, status=400)
        score = ReactionScore.objects.create(name=name, milliseconds=milliseconds)
        rank = ReactionScore.objects.filter(milliseconds__lt=milliseconds).count() + 1
        return JsonResponse({
            'ok': True,
            'rank': rank,
            'score': {
                'name': score.name,
                'milliseconds': score.milliseconds,
                'date': timezone.localtime(score.created_at).strftime('%Y-%m-%d'),
            },
            'leaderboard': reaction_leaderboard(),
        })
    return render(request, 'blog/reaction.html', {'leaderboard': reaction_leaderboard()})


def privacy(request):
    return render(request, 'blog/privacy.html')


def health(request):
    response = HttpResponse('ok', content_type='text/plain')
    response['Cache-Control'] = 'no-store'
    return response


def baidu_verify(request):
    return HttpResponse('95c775f9d22f945c94ed9bbd11a1e6f4', content_type='text/plain')
