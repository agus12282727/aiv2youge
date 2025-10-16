const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');

const router = express.Router();

// ===== KONFIGURASI =====
const SYSTEM_PROMPT = "Kamu adalah AI z-5s, asisten yang cerdas dan ramah. Jawablah dengan singkat, jelas, dan menggunakan bahasa yang mudah dimengerti.";

// ===== KELAS API Z.AI (GLM-4.6) =====
class EventStreamParser extends Transform {
    constructor(options) {
        super({ ...options, readableObjectMode: true });
        this.buffer = '';
    }
    _transform(chunk, encoding, callback) {
        this.buffer += chunk.toString();
        let boundary = this.buffer.indexOf('\n');
        while (boundary !== -1) {
            const line = this.buffer.substring(0, boundary).trim();
            this.buffer = this.buffer.substring(boundary + 1);
            if (line.startsWith('data:')) {
                const jsonString = line.substring(5).trim();
                if (jsonString) {
                    try {
                        const parsedJson = JSON.parse(jsonString);
                        this.push(parsedJson);
                    } catch (error) {}
                }
            }
            boundary = this.buffer.indexOf('\n');
        }
        callback();
    }
}

class ZAI {
    constructor() {
        this.ins = axios.create({
            baseURL: 'https://chat.z.ai',
            headers: { 'user-agent': 'Mozilla/5.0 (Android 15; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0' }
        });
        this.t = 'Wi5haSBDaGF0IC0gRnJlZSBBSSBwb3dlcmVkIGJ5IEdMTS00LjYgJiBHTE0tNC41';
        this._model = {
            'glm-4.6': 'GLM-4-6-API-V1',
            'glm-4.5v': 'glm-4.5v',
            'glm-4.5': '0727-360B-API',
            'glm-4-flash': 'glm-4-flash'
        };
    }

    sign(g, v, b, w, m, o, e) {
        let [r, i, h, j, t] = [
            new URL('/c/' + m, g), String(Date.now()), crypto.randomUUID(),
            Intl.DateTimeFormat(), new Date(),
        ], [p, c] = [
            { timestamp: i, requestId: h, user_id: v },
            { version: "0.0.1", platform: "web", token: b, user_agent: e, language: 'id-ID', languages: 'id-ID,en-US,id,en', timezone: j.resolvedOptions().timeZone, cookie_enabled: 'true', screen_width: '461', screen_height: '1024', screen_resolution: '461x1024', viewport_height: '1051', viewport_width: '543', viewport_size: '543x1051', color_depth: '24', pixel_ratio: '1.328460693359375', current_url: r.href, pathname: r.pathname, search: r.search, hash: r.hash, host: r.host, hostname: r.hostname, protocol: r.protocol, referrer: '', title: w, timezone_offset: String(t.getTimezoneOffset()), local_time: t.toISOString(), utc_time: t.toUTCString(), is_mobile: 'true', is_touch: 'true', max_touch_points: '5', browser_name: 'Chrome', os_name: 'Android' }
        ], a = { ...p, ...c }, [n, x, y, z] = [
            new URLSearchParams(a).toString(),
            [...Object.entries(p).sort()].join(','),
            Buffer.from(String.fromCharCode(...(new Uint8Array((new TextEncoder()).encode(o.trim())))), 'binary').toString('base64'),
            Math.floor(Number(i) / 300000)
        ], d = crypto.createHmac('sha256', 'junjie').update(String(z)).digest('hex'), s = crypto.createHmac('sha256', d).update([x, y, i].join('|')).digest('hex');
        return {
            signature: s,
            params: { ...a, signature_timestamp: i }
        };
    }

    /**
     * Mengirim request ke API dan mengembalikan stream respons mentah.
     * @param {Array} messages - Array percakapan
     * @param {string} chat_id - ID sesi obrolan
     * @param {string} model - Model yang digunakan
     * @returns {Promise<Stream>} Stream dari API
     */
    async getChatStream(messages, chat_id, model = 'glm-4.6') {
        if (!this._model[model]) throw new Error(`Model tidak tersedia. Pilih dari: ${Object.keys(this._model).join(', ')}`);

        const usr = await this.ins.get('/api/v1/auths/');
        const question = messages[messages.length - 1].content;

        const xx = this.sign(this.ins.defaults.baseURL, usr.data.id, usr.data.token, Buffer.from(this.t, 'base64').toString(), chat_id, question, this.ins.defaults.headers.common['user-agent']);

        const res = await this.ins.post('/api/chat/completions', {
            messages: messages,
            model: this._model[model],
            chat_id: chat_id,
            id: crypto.randomUUID(),
            stream: true
        }, {
            headers: {
                authorization: `Bearer ${usr.data.token}`,
                cookie: usr.headers['set-cookie'].join('; '),
                'x-signature': xx.signature,
                'x-fe-version': 'prod-fe-1.0.52'
            },
            params: xx.params,
            responseType: 'stream' // Penting untuk mendapatkan stream
        });

        return res.data;
    }
}

// Inisialisasi ZAI client
const zaiClient = new ZAI();

// ===== API ENDPOINTS =====

// Chat endpoint dengan streaming
router.post('/chat', async (req, res) => {
    try {
        const { message, chatHistory = [] } = req.body;
        
        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        // Generate unique chat ID for this session
        const chatId = crypto.randomUUID();
        
        // Prepare messages for API
        const messagesForApi = [
            { role: 'system', content: SYSTEM_PROMPT },
            ...chatHistory,
            { role: 'user', content: message }
        ];

        // Set headers for Server-Sent Events
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type'
        });

        try {
            // Get stream from API
            const stream = await zaiClient.getChatStream(messagesForApi, chatId);
            
            let fullResponse = '';
            const parser = new EventStreamParser();

            // Process stream and forward to client
            Readable.from(stream)
                .pipe(parser)
                .on('data', (event) => {
                    if (event.data?.delta_content) {
                        const delta = event.data.delta_content;
                        fullResponse += delta;
                        
                        // Send delta to client
                        res.write(`data: ${JSON.stringify({ delta: delta })}\n\n`);
                    }
                })
                .on('end', () => {
                    // Send end signal
                    res.write(`data: ${JSON.stringify({ done: true, fullResponse: fullResponse })}\n\n`);
                    res.end();
                })
                .on('error', (error) => {
                    console.error('Stream error:', error);
                    res.write(`data: ${JSON.stringify({ error: 'Stream processing error' })}\n\n`);
                    res.end();
                });

        } catch (apiError) {
            console.error('API Error:', apiError);
            res.write(`data: ${JSON.stringify({ error: 'Failed to get AI response' })}\n\n`);
            res.end();
        }

    } catch (error) {
        console.error('Chat endpoint error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health check endpoint
router.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'Z-5 X AI API is running' });
});

// Model info endpoint
router.get('/models', (req, res) => {
    const models = Object.keys(zaiClient._model).map(key => ({
        id: key,
        name: zaiClient._model[key]
    }));
    res.json({ models });
});

module.exports = router;