from django import forms

from .models import Comment


class CommentForm(forms.ModelForm):
    class Meta:
        model = Comment
        fields = ('name', 'email', 'body')
        widgets = {
            'name': forms.TextInput(attrs={'placeholder': '昵称'}),
            'email': forms.EmailInput(attrs={'placeholder': '邮箱（不会公开）'}),
            'body': forms.Textarea(attrs={'placeholder': '说点什么…', 'rows': 4}),
        }
