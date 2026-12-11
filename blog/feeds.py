from django.contrib.syndication.views import Feed
from django.urls import reverse
from django.utils.feedgenerator import Atom1Feed
from django.utils.translation import gettext_lazy as _

from .models import Post


class LatestPostsFeed(Feed):
    title = 'WarpBit'
    link = '/'
    description = _('最新发布的文章')

    def items(self):
        return Post.objects.filter(status='published')[:10]

    def item_title(self, item):
        return item.localized_title

    def item_description(self, item):
        return item.localized_body[:200]

    def item_author_name(self, item):
        return item.author.get_full_name() or item.author.username

    def item_pubdate(self, item):
        return item.publish

    def item_link(self, item):
        return reverse(
            'blog:post_detail',
            args=[item.publish.year, item.publish.month, item.publish.day, item.slug],
        )


class LatestPostsAtomFeed(LatestPostsFeed):
    feed_type = Atom1Feed
    subtitle = LatestPostsFeed.description
