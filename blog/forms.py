from django import forms
from django.utils.translation import gettext_lazy as _

from .models import Comment


class CommentForm(forms.ModelForm):
    class Meta:
        model = Comment
        fields = ('name', 'email', 'body')
        widgets = {
            'name': forms.TextInput(attrs={'placeholder': _('昵称')}),
            'email': forms.EmailInput(attrs={'placeholder': _('邮箱（不会公开）')}),
            'body': forms.Textarea(attrs={'placeholder': _('说点什么…'), 'rows': 4}),
        }
