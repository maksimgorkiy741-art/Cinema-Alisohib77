
const express = require('express');

const app = express();
app.use(express.static('public'));

const API_TOKEN = process.env.TMDB_TOKEN;
const API = 'https://api.themoviedb.org/3';

async function tmdb(path) {
  if (!API_TOKEN) {
    throw new Error('TMDB_TOKEN не настроен');
  }

  const response = await fetch(API + path, {
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      accept: 'application/json'
    }
  });

  if (!response.ok) {
    throw new Error(`TMDB error: ${response.status}`);
  }

  return response.json();
}

app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();

    if (!q || q.length > 100) {
      return res.json([]);
    }

    const params = new URLSearchParams({
      query: q,
      language: 'ru-RU',
      include_adult: 'false',
      page: '1'
    });

    const data = await tmdb('/search/multi?' + params);
    const query = q.toLowerCase();

    const results = (data.results || [])
      .filter(item =>
        ['movie', 'tv'].includes(item.media_type) &&
        (item.title || item.name)
      )
      .sort((a, b) => {
        const titleA = (a.title || a.name).toLowerCase();
        const titleB = (b.title || b.name).toLowerCase();

        const exactA = titleA === query ? 1 : 0;
        const exactB = titleB === query ? 1 : 0;

        return exactB - exactA ||
          (b.popularity || 0) - (a.popularity || 0);
      })
      .slice(0, 12)
      .map(item => ({
        id: item.id,
        type: item.media_type,
        title: item.title || item.name,
        originalTitle:
          item.original_title || item.original_name || '',
        year: (
          item.release_date || item.first_air_date || ''
        ).slice(0, 4),
        description:
          item.overview || 'Описание пока отсутствует.',
        rating: item.vote_average || 0,
        poster: item.poster_path
          ? 'https://image.tmdb.org/t/p/w500' + item.poster_path
          : null,
        backdrop: item.backdrop_path
          ? 'https://image.tmdb.org/t/p/w1280' + item.backdrop_path
          : null
      }));

    res.json(results);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: 'Ошибка поиска. Проверь TMDB_TOKEN.'
    });
  }
});

app.get('/api/watch/:type/:id', async (req, res) => {
  try {
    const { type, id } = req.params;

    if (!['movie', 'tv'].includes(type) ||
        !/^\d+$/.test(id)) {
      return res.status(400).json({
        error: 'Неверный запрос'
      });
    }

    const data = await tmdb(
      `/${type}/${id}/watch/providers`
    );

    const country = data.results?.UZ ||
                    data.results?.US;

    res.json({
      country: data.results?.UZ ? 'UZ' : 'US',
      link: country?.link || null,
      providers: [
        ...(country?.flatrate || []),
        ...(country?.rent || []),
        ...(country?.buy || [])
      ]
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: 'Не удалось получить источники просмотра'
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log('CINEMAUZ запущен!');
  console.log('Port: ' + PORT);
});

