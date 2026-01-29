require('dotenv').config();
const axios = require('axios');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODELS = [
    'kimi-k2.5:cloud',
    'deepseek-v3.1:671b-cloud',
    'qwen3-coder:480b-cloud',
    'gpt-oss:120b-cloud',
    'glm-4.7:cloud'
];

const MOCK_MARKET = {
    question: "Bitcoin Up or Down - 15m Window",
    upPrice: 0.45,
    downPrice: 0.55
};

async function testModel(model) {
    console.log(`\n🤖 Testing model: ${model}...`);
    const start = Date.now();

    const prompt = `You are a crypto trader. 
Market: ${MOCK_MARKET.question}
UP Price: $${MOCK_MARKET.upPrice} (44% prob)
DOWN Price: $${MOCK_MARKET.downPrice} (56% prob)

Predict direction (UP/DOWN) and confidence (0-1). Respond in JSON ONLY: {"direction": "UP/DOWN", "confidence": 0.0-1.0, "reason": "brief"}`;

    try {
        const response = await axios.post(
            `${OLLAMA_URL}/api/generate`,
            {
                model: model,
                prompt: prompt,
                stream: false,
                options: { temperature: 0.1 }
            },
            { timeout: 60000 } // 60s timeout
        );

        const duration = ((Date.now() - start) / 1000).toFixed(2);
        const content = response.data.response;
        const jsonMatch = content.match(/\{[\s\S]*\}/);

        if (jsonMatch) {
            const result = JSON.parse(jsonMatch[0]);
            console.log(`   ✅ Success (${duration}s)`);
            console.log(`   🎯 Prediction: ${result.direction} (${(result.confidence * 100).toFixed(0)}%)`);
            console.log(`   💡 Reasoning: ${result.reason}`);
            return { model, success: true, duration, result };
        } else {
            console.log(`   ⚠️ Response not JSON (${duration}s)`);
            console.log(`   📝 Output: ${content.substring(0, 100)}...`);
            return { model, success: false, error: 'Invalid format' };
        }

    } catch (error) {
        const duration = ((Date.now() - start) / 1000).toFixed(2);
        console.log(`   ❌ Failed (${duration}s): ${error.message}`);
        return { model, success: false, error: error.message };
    }
}

async function runBenchmark() {
    console.log('🏎️ STARTING AI MODEL BENCHMARK');
    console.log('=================================');

    const results = [];

    for (const model of MODELS) {
        const result = await testModel(model);
        results.push(result);
    }

    console.log('\n📊 BENCHMARK RESULTS');
    console.log('=================================');
    console.table(results.map(r => ({
        Model: r.model,
        Success: r.success ? '✅' : '❌',
        Time: r.duration + 's',
        Prediction: r.success ? r.result.direction : '-',
        Conf: r.success ? (r.result.confidence * 100).toFixed(0) + '%' : '-'
    })));
}

runBenchmark();
