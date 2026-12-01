import datetime

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from .models import Comment, Post, Tag


def create_post(title, slug, days=0, status='published', author=None):
    return Post.objects.create(
        title=title,
        slug=slug,
        author=author or User.objects.get_or_create(username='作者')[0],
        body=f'{title} 的正文内容',
        publish=timezone.now() - datetime.timedelta(days=days),
        status=status,
    )


class PostModelTests(TestCase):
    def test_str_returns_title(self):
        post = create_post('模型测试', 'model-test')
        self.assertEqual(str(post), '模型测试')

    def test_get_absolute_url(self):
        post = create_post('URL 测试', 'url-test')
        expected = (
            f'/{post.publish.year}/{post.publish.month}/{post.publish.day}/url-test/'
        )
        self.assertEqual(post.get_absolute_url(), expected)


class PostListViewTests(TestCase):
    def test_only_published_posts_shown(self):
        create_post('已发布文章', 'published-post')
        create_post('草稿文章', 'draft-post', status='draft')
        response = self.client.get(reverse('blog:post_list'))
        self.assertContains(response, '已发布文章')
        self.assertNotContains(response, '草稿文章')

    def test_pagination_five_per_page(self):
        for i in range(7):
            create_post(f'文章 {i}', f'post-{i}')
        response = self.client.get(reverse('blog:post_list'))
        self.assertEqual(len(response.context['posts']), 5)
        response = self.client.get(reverse('blog:post_list'), {'page': 2})
        self.assertEqual(len(response.context['posts']), 2)

    def test_invalid_page_falls_back_to_last_page(self):
        for i in range(7):
            create_post(f'文章 {i}', f'post-{i}')
        response = self.client.get(reverse('blog:post_list'), {'page': 99})
        self.assertEqual(response.context['posts'].number, 2)

    def test_search_filters_by_keyword(self):
        create_post('Django 教程', 'django-tutorial')
        create_post('美食日记', 'food-diary')
        response = self.client.get(reverse('blog:post_list'), {'q': 'django'})
        self.assertContains(response, 'Django 教程')
        self.assertNotContains(response, '美食日记')

    def test_tag_filter(self):
        tag = Tag.objects.create(name='Python', slug='python')
        tagged = create_post('Python 文章', 'python-post')
        tagged.tags.add(tag)
        create_post('其他文章', 'other-post')
        response = self.client.get(
            reverse('blog:post_list_by_tag', args=['python'])
        )
        self.assertContains(response, 'Python 文章')
        self.assertNotContains(response, '其他文章')

    def test_unknown_tag_returns_404(self):
        response = self.client.get(
            reverse('blog:post_list_by_tag', args=['missing'])
        )
        self.assertEqual(response.status_code, 404)


class PostDetailViewTests(TestCase):
    def setUp(self):
        self.post = create_post('详情测试', 'detail-test')

    def detail_url(self):
        p = self.post
        return reverse(
            'blog:post_detail',
            args=[p.publish.year, p.publish.month, p.publish.day, p.slug],
        )

    def test_detail_renders_post(self):
        response = self.client.get(self.detail_url())
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, '详情测试')

    def test_draft_post_returns_404(self):
        post = create_post('草稿详情', 'draft-detail', status='draft')
        url = reverse(
            'blog:post_detail',
            args=[post.publish.year, post.publish.month, post.publish.day, post.slug],
        )
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_comment_submission(self):
        url = self.detail_url()
        response = self.client.post(url, {
            'name': '访客',
            'email': 'visitor@example.com',
            'body': '写得不错！',
        })
        self.assertRedirects(response, url)
        self.assertTrue(
            Comment.objects.filter(post=self.post, name='访客').exists()
        )

    def test_invalid_comment_not_saved(self):
        response = self.client.post(self.detail_url(), {
            'name': '访客',
            'email': '不是邮箱',
            'body': '内容',
        })
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Comment.objects.exists())

    def test_only_active_comments_shown(self):
        Comment.objects.create(
            post=self.post, name='张三', email='z@example.com', body='好文！'
        )
        Comment.objects.create(
            post=self.post, name='李四', email='l@example.com',
            body='已隐藏', active=False,
        )
        response = self.client.get(self.detail_url())
        self.assertContains(response, '张三')
        self.assertNotContains(response, '已隐藏')


class ArchiveViewTests(TestCase):
    def test_archive_lists_published_posts(self):
        create_post('归档测试', 'archive-test')
        create_post('草稿归档', 'draft-archive', status='draft')
        response = self.client.get(reverse('blog:post_archive'))
        self.assertContains(response, '归档测试')
        self.assertNotContains(response, '草稿归档')


class FeedTests(TestCase):
    def test_rss_feed_contains_published_posts(self):
        create_post('订阅测试', 'feed-test')
        response = self.client.get(reverse('blog:post_feed'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, '订阅测试')

    def test_atom_feed_works(self):
        create_post('Atom 测试', 'atom-test')
        response = self.client.get(reverse('blog:post_feed_atom'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Atom 测试')


class SitemapTests(TestCase):
    def test_sitemap_contains_published_posts(self):
        post = create_post('站点地图测试', 'sitemap-test')
        response = self.client.get('/sitemap.xml')
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, post.get_absolute_url())
