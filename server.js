
const express = require('express');
const app = express();

app.use(express.static('public'));

function allowedLicense(meta) {
  const license = meta.licenseurl || '';
  const rights = meta.rights || '';

  return (
    /creativecommons\.org\/licenses\/(by|by-sa)(\/|$)/i.test(license) ||
    /creativecommons\.org\/publicdomain\/zero/i.test(license) ||
    /creativecommons\.org\/publicdomain\/mark/i.test(license) ||
    /public.?domain/i.test(rights)
  );
}

function chooseVideo(files) {
  const formats = ['mp4', 'webm', 'ogv'];

  return files
    .filter(file => {
      if (!file.name || file.private === 'true') return false;

      const extension = file.name.split('.').pop().toLowerCase();

      return formats.includes(extension);
    })
    .sort((a, b) => {
      const extA = a.name.split('.').pop().toLowerCase();
      const extB = b.name.split('.').pop().toLowerCase();

      return formats.indexOf(extA) - formats.indexOf(extB);
    })[0];
}

app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();

    if (!q || q.length > 100) {
      return res.json([]);
    }

    const params = new URLSearchParams({
      q: `mediatype:movies AND "${q.replace(/"/g, '')}"`,
      fl: 'identifier,title,year',
      rows: '30',
      output: 'json'
    });

    const response = await fetch(
      'https://archive.org/advancedsearch.php?' + params
    );

    if (!response.ok) throw new Error('Archive search error');

    const data = await response.json();
    const docs = data.response?.docs || [];

    const normalize = text =>
      String(text || '').toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, '');

    const sorted = docs.sort((a, b) => {
      const exactA = normalize(a.title) === normalize(q) ? 1 : 0;
      const exactB = normalize(b.title) === normalize(q) ? 1 : 0;
      return exactB - exactA;
    });

    for (const item of sorted.slice(0, 15)) {
      try {
        const metaResponse = await fetch(
          'https://archive.org/metadata/' +
          encodeURIComponent(item.identifier)
        );

        if (!metaResponse.ok) continue;

        const meta = await metaResponse.json();

        if (!allowedLicense(meta.metadata || {})) continue;

        const video = chooseVideo(meta.files || []);

        if (!video) continue;

        return res.json([{
          title: item.title,
          year: item.year || '',
          image:
            `https://archive.org/services/img/${encodeURIComponent(item.identifier)}`,
          video:
            `https://archive.org/download/${encodeURIComponent(item.identifier)}/${video.name.split('/').map(encodeURIComponent).join('/')}`,
          link:
            `https://archive.org/details/${encodeURIComponent(item.identifier)}`
        }]);
      } catch (error) {
        console.log(error.message);
      }
    }

    res.json([]);
  } catch (error) {
    console.log(error.message);
    res.status(500).json({ error: 'Ошибка поиска' });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log('CINEMAUZ запущен!');
  console.log('Port: ' + PORT);
});

