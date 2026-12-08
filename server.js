
const express = require('express');

const app = express();

app.use(express.static('public'));

app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();

    if (!q || q.length > 100) {
      return res.json([]);
    }

    const params = new URLSearchParams({
      q: `mediatype:movies AND "${q}"`,
      fl: 'identifier,title,year',
      rows: '20',
      output: 'json'
    });

    const response = await fetch(
      'https://archive.org/advancedsearch.php?' + params
    );

    if (!response.ok) throw new Error('Archive error');

    const data = await response.json();
    const docs = data.response?.docs || [];

    const results = await Promise.all(
      docs.map(async item => {
        try {
          const metaResponse = await fetch(
            'https://archive.org/metadata/' +
            encodeURIComponent(item.identifier)
          );

          const meta = await metaResponse.json();
          const license = meta.metadata?.licenseurl || '';

          const allowed =
            /creativecommons\.org\/licenses\/(by|by-sa)(\/|$)/i.test(license) ||
            /creativecommons\.org\/publicdomain\/zero/i.test(license) ||
            /creativecommons\.org\/publicdomain\/mark/i.test(license) ||
            /public.?domain/i.test(meta.metadata?.rights || '');

          if (!allowed) return null;

          return {
            title: item.title,
            year: item.year || '',
            id: item.identifier,
            image: `https://archive.org/services/img/${encodeURIComponent(item.identifier)}`,
            link: `https://archive.org/details/${encodeURIComponent(item.identifier)}`
          };
        } catch {
          return null;
        }
      })
    );

    res.json(results.filter(Boolean));
  } catch (error) {
    console.log(error.message);
    res.status(500).json({ error: 'Ошибка поиска' });
  }
});

app.listen(3000, '0.0.0.0', () => {
  console.log('ALISOHIB CINEMA AI запущен!');
  console.log('http://localhost:3000');
});

