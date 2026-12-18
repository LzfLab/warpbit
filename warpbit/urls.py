from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.contrib.sitemaps.views import sitemap
from django.http import HttpResponseRedirect
from django.urls import include, path
from django.conf.urls.i18n import i18n_patterns
from django.utils import translation
from django.views.generic import TemplateView

from blog.sitemaps import PostSitemap
from blog.views import baidu_verify, health

sitemaps = {'posts': PostSitemap}


def home_redirect(request):
    lang = translation.get_language() or 'zh-hans'
    if lang not in ('en', 'zh-hans'):
        lang = 'zh-hans'
    target = '/' + lang + '/'
    query = request.META.get('QUERY_STRING')
    if query:
        target += '?' + query
    return HttpResponseRedirect(target)


def zh_redirect(request, rest=''):
    target = '/zh-hans/' + rest
    query = request.META.get('QUERY_STRING')
    if query:
        target += '?' + query
    return HttpResponseRedirect(target)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('logout/', auth_views.LogoutView.as_view(next_page='blog:post_list'), name='logout'),
    path('i18n/', include('django.conf.urls.i18n')),
    path('sitemap.xml', sitemap, {'sitemaps': sitemaps}, name='sitemap'),
    path('healthz', health, name='healthz'),
    path('ads.txt', TemplateView.as_view(template_name='ads.txt', content_type='text/plain'), name='ads_txt'),
    path('baidu_verify_codeva-jhNwjFIHWj.html', baidu_verify, name='baidu_verify'),
    path('', home_redirect, name='home'),
    path('zh/', zh_redirect, name='zh_home'),
    path('zh/<path:rest>', zh_redirect, name='zh_alias'),
]

urlpatterns += i18n_patterns(
    path('', include('blog.urls', namespace='blog')),
    prefix_default_language=True,
)
