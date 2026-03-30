// AI Clipart Generator - Backend Proxy Server
// Securely proxies requests to Stability AI API
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Rate limiting - 10 requests per minute per IP
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Too many requests. Please wait a minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Generate clipart endpoint
app.post('/api/generate', async (req, res) => {
  try {
    const { image, prompt, intensity = 0.75 } = req.body;

    // Validate input
    if (!image) return res.status(400).json({ error: 'Image is required' });
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
    if (typeof image !== 'string' || image.length > 10000000) {
      return res.status(400).json({ error: 'Invalid image data' });
    }
    if (typeof prompt !== 'string' || prompt.length > 500) {
      return res.status(400).json({ error: 'Prompt too long (max 500 chars)' });
    }

    const apiKey = process.env.STABILITY_API_KEY;
    if (!apiKey || apiKey === 'your_stability_api_key_here') {
      return res.status(500).json({ error: 'API key not configured' });
    }

    // Convert base64 to buffer
    const imageBuffer = Buffer.from(image, 'base64');

    // Create form data for Stability API
    const FormData = (await import('node-fetch')).default ? null : null;
    const { Blob } = require('buffer');

    // Use Stability AI image-to-image
    const formData = new (require('form-data'))();
    formData.append('init_image', imageBuffer, {
      filename: 'input.jpg',
      contentType: 'image/jpeg',
    });
    formData.append('init_image_mode', 'IMAGE_STRENGTH');
    formData.append('image_strength', (1 - intensity * 0.6).toString());
    formData.append('text_prompts[0][text]', `clipart style, ${prompt}, white background, clean edges, digital art`);
    formData.append('text_prompts[0][weight]', '1');
    formData.append('text_prompts[1][text]', 'blurry, photo, realistic, noisy, low quality');
    formData.append('text_prompts[1][weight]', '-1');
    formData.append('cfg_scale', '12');
    formData.append('samples', '1');
    formData.append('steps', '30');
    formData.append('style_preset', 'digital-art');

    const fetch = (await import('node-fetch')).default;
    const response = await fetch(
      'https://api.stability.ai/v1/generation/stable-diffusion-xl-1024-v1-0/image-to-image',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...formData.getHeaders(),
        },
        body: formData,
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Stability API error:', response.status, errorText);
      return res.status(response.status).json({
        error: `AI generation failed (${response.status})`
      });
    }

    const data = await response.json();
    if (!data.artifacts || !data.artifacts[0]) {
      return res.status(500).json({ error: 'No image generated' });
    }

    res.json({ image: data.artifacts[0].base64 });
  } catch (error) {
    console.error('Generation error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 AI Clipart Backend running on port ${PORT}`);
  console.log(`📡 Health check: http://localhost:${PORT}/api/health`);
});
