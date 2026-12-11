import { createNewsCard } from '../../components/news-card.js';
import { getGameNews } from '../../components/news-data.js';

export async function loadLatestNews() {
  const container = document.getElementById('last-new-container');
  if (!container) return;

  try {
    const response = await fetch('json/games.json');
    if (!response.ok) throw new Error(`Не удалось загрузить json/games.json: ${response.status}`);
    const data = await response.json();
    const latest = getGameNews(data.projects || {})
      .filter(article => Number.isFinite(article.timestamp))
      .sort((a, b) => b.timestamp - a.timestamp)[0];

    if (!latest) {
      container.textContent = 'Пока нет новостей.';
      return;
    }

    container.appendChild(createNewsCard(latest, {
      featured: true,
      onOpen: () => window.location.assign('news.html')
    }));
  } catch (error) {
    console.error('Ошибка загрузки последней новости:', error);
    container.textContent = 'Не удалось загрузить последнюю новость.';
  }
}
