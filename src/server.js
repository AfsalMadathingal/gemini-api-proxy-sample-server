// src/server.js
require('dotenv').config(); // Load environment variables from .env
const express = require('express');
const cors = require('cors');
const { generateContent, generateContentStream } = require('./aiService'); // Import our AI service

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(express.json()); // To parse JSON request bodies
app.use(cors());         // Enable CORS for all routes (adjust as needed for production)

// Root endpoint for health check
app.get('/', (req, res) => {
    res.send('Gemini API Proxy is running!');
});

// Proxy endpoint for v1/models
// Used on startup to populate the model selector and verify the proxy is reachable
app.get('/v1/models', (req, res) => {
    res.json({
        data: [
            {
                id: "gemini-2.5-flash",
                description: "Gemini 2.5 Flash"
            },
            {
                id: "gemini-2.5-pro",
                description: "Gemini 2.5 Pro"
            },
            {
                id: "gemini-2.0-flash",
                description: "Gemini 2.0 Flash"
            }
        ]
    });
});

// Proxy endpoint for v1/messages
// This endpoint expects a POST request with a body like:
// {
//     "messages": [
//         { "role": "user", "content": "Hello, how are you?" },
//         { "role": "model", "content": "I'm doing great! How can I help?" },
//         { "role": "user", "content": "Tell me a joke." }
//     ],
//     "model": "gemini-2.5-flash", // Optional, defaults to 'gemini-2.5-flash'
//     "temperature": 0.7,    // Optional, for generation config
//     "topP": 0.95           // Optional, for generation config
// }
app.post('/v1/messages', async (req, res) => {
    const { messages, model: reqModel, temperature, topP, stream } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Messages array is required.' });
    }

    // Map outdated or quota-exceeded models to our working 2.5 models
    let modelToUse = reqModel && typeof reqModel === 'string' ? reqModel : 'gemini-2.5-flash';
    if (modelToUse === 'gemini-pro' || modelToUse === 'gemini-1.5-pro') {
        modelToUse = 'gemini-2.5-pro';
    } else if (modelToUse === 'gemini-1.5-flash' || modelToUse === 'gemini-2.0-flash') {
        modelToUse = 'gemini-2.5-flash';
    }

    const generationConfig = {};
    if (typeof temperature === 'number' && temperature >= 0 && temperature <= 1) {
        generationConfig.temperature = temperature;
    }
    if (typeof topP === 'number' && topP >= 0 && topP <= 1) {
        generationConfig.topP = topP;
    }
    // Add other generationConfig parameters as needed

    try {
        if (stream) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');

            const chunkStream = await generateContentStream(messages, modelToUse, generationConfig);

            for await (const chunk of chunkStream) {
                const text = chunk.text();
                // Send SSE stream matching chat API stream formats
                if (text) {
                    res.write(`data: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text } })}\n\n`);
                }
            }
            res.write('data: [DONE]\n\n');
            res.end();
            return;
        }

        const geminiResponseText = await generateContent(messages, modelToUse, generationConfig);

        // Respond with the generated text in a structured way, similar to many chat APIs
        res.json({
            role: 'model',
            content: geminiResponseText,
            model: modelToUse
        });
    } catch (error) {
        console.error('Error in /v1/messages endpoint:', error);
        res.status(500).json({ error: error.message || 'Failed to communicate with Gemini API.' });
    }
});

// Start the server
app.listen(port, () => {
    console.log(`Gemini Proxy server listening at http://localhost:${port}`);
    console.log(`API Key: ${process.env.GEMINI_API_KEY ? 'Loaded' : 'NOT LOADED - Check .env'}`);
});
