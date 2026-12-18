from django.urls import path

from . import views
from .feeds import LatestPostsAtomFeed, LatestPostsFeed

app_name = 'blog'

urlpatterns = [
    path('', views.post_list, name='post_list'),
    path('tag/<slug:tag_slug>/', views.post_list, name='post_list_by_tag'),
    path('archive/', views.post_archive, name='post_archive'),
    path('yugioh/', views.yugioh, name='yugioh'),
    path('gomoku/', views.gomoku, name='gomoku'),
    path('snake/', views.snake, name='snake'),
    path('tank/', views.tank, name='tank'),
    path('reaction/', views.reaction, name='reaction'),
    path('tools/', views.tools, name='tools'),
    path('ai/', views.ai_news, name='ai_news'),
    path('vps/', views.vps_news, name='vps_news'),
    path('subscribe/', views.subscribe, name='subscribe'),
    path('privacy/', views.privacy, name='privacy'),
    path('feed/rss/', LatestPostsFeed(), name='post_feed'),
    path('feed/atom/', LatestPostsAtomFeed(), name='post_feed_atom'),
    path(
        '<int:year>/<int:month>/<int:day>/<slug:slug>/',
        views.post_detail,
        name='post_detail',
    ),
]
