from django.urls import path
from . import views

urlpatterns = [
    path('', views.home, name='home'),

    path(
        'generate-routes/',
        views.generate_routes,
        name='generate_routes'
    ),
]