require('dotenv').config(); // Load environment variables from .env file
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Access your API key as an environment variable
const API_KEY = process.env.GEMINI_API_KEY;

if (!API_KEY) {
    console.error('Error: GEMINI_API_KEY is not set in the .env file.');
    process.exit(1); // Exit the process if the API key is missing
}

const genAI = new GoogleGenerativeAI(API_KEY);

/**
 * Communicates with the Google Gemini model to generate content.
 *
 * @param {Array<Object>} messages - An array of message objects, each with 'role' and 'content'.
 *                                   e.g., [{ role: 'user', content: 'Hello' }, { role: 'model', content: 'Hi there!' }]
 * @param {string} modelName - The name of the Gemini model to use (e.g., 'gemini-2.5-flash', 'gemini-2.5-pro').
 * @param {Object} [generationConfig={}] - Optional configuration for content generation (e.g., temperature, topP).
 * @returns {Promise<string>} The generated text content from the model.
 * @throws {Error} If the API call fails or no text content is returned.
 */
async function generateContent(messages, modelName = 'gemini-2.5-flash', generationConfig = {}) {
    const model = genAI.getGenerativeModel({ model: modelName });

    // Transform messages into the format expected by the Gemini API
    // The Gemini API expects 'parts' array inside 'contents'
    const formattedContents = messages.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model', // Ensure roles are 'user' or 'model'
        parts: [{ text: msg.content }]
    }));

    try {
        const result = await model.generateContent({
            contents: formattedContents,
            generationConfig: generationConfig
            // You can add safetySettings here if needed
        });
        const response = await result.response;
        const text = response.text();

        if (!text) {
            console.warn('Gemini API returned no text content.', response);
            throw new Error('No text content received from Gemini API.');
        }

        return text;
    } catch (error) {
        console.error('Error calling Gemini API:', error.message);
        throw new Error('Failed to generate content from Gemini API.');
    }
}

async function generateContentStream(messages, modelName = 'gemini-2.5-flash', generationConfig = {}) {
    const model = genAI.getGenerativeModel({ model: modelName });

    const formattedContents = messages.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }]
    }));

    try {
        const result = await model.generateContentStream({
            contents: formattedContents,
            generationConfig: generationConfig
        });

        return result.stream;
    } catch (error) {
        console.error('Error calling Gemini API Stream:', error.message);
        throw new Error('Failed to generate content stream from Gemini API.');
    }
}

module.exports = {
    generateContent,
    generateContentStream
};
