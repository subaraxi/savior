// copied unchanged from ~/code/Savior/popup.js for comparison
function runAdvancedSaviorScraper(mode) {
    const hostname = window.location.hostname;
    let platform = "unknown";
    if (hostname.includes("qwen")) platform = "qwen";
    else if (hostname.includes("claude")) platform = "claude";
    else if (hostname.includes("chatgpt") || hostname.includes("openai")) platform = "chatgpt";
    else if (hostname.includes("gemini") || hostname.includes("google")) platform = "gemini";

    const titleRaw = document.title.replace(/[^\w\s-]/gi, '').trim() || "chat-export";
    const title = titleRaw.toLowerCase().replace(/\s+/g, '-');
    const dateStr = new Date().toISOString().split('T')[0];

    function computeMinHashSignature(text) {
        const cleanText = text.toLowerCase().replace(/\s+/g, ' ').trim();
        const shingles = new Set();
        for (let i = 0; i < cleanText.length - 2; i++) {
            shingles.add(cleanText.substr(i, 3));
        }
        if (shingles.size === 0) return 0;

        let hash = 2166136261;
        for (let shingle of shingles) {
            for (let i = 0; i < shingle.length; i++) {
                hash ^= shingle.charCodeAt(i);
                hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
            }
        }
        return (hash >>> 0).toString(16);
    }

    function parseDOMBlocks() {
        // Universal selectors including Gemini message containers (model-response, query-content, message-content)
        const blocks = document.querySelectorAll(
            '.message-content, .markdown, div[class*="prose"], [data-testid*="message"], ' +
            'model-response, query-content, .model-response-text, .user-query-container'
        );
        let messageMap = new Map();

        blocks.forEach(block => {
            const text = block.innerText.trim();
            if (text.length > 5) {
                const signature = computeMinHashSignature(text.substring(0, 150));
                if (!messageMap.has(signature)) {
                    const parent = block.closest('article, [class*="message"], [class*="right"], model-response, query-content') || block.parentElement;
                    const isUser = parent && (
                        parent.tagName === 'QUERY-CONTENT' ||
                        parent.className.includes("user") || 
                        parent.className.includes("right") ||
                        parent.className.includes("query") ||
                        parent.getAttribute('data-is-user') === 'true' ||
                        text.startsWith("You")
                    );

                    messageMap.set(signature, {
                        role: isUser ? "Human" : "Assistant",
                        content: text
                    });
                }
            }
        });
        return Array.from(messageMap.values());
    }

    const turns = parseDOMBlocks();
    if (!turns.length) return null;

    let targetTurns = turns;
    let modeSuffix = "";

    if (mode === 'single') {
        targetTurns = [turns[turns.length - 1]];
        modeSuffix = "-single";
    }

    let md = `---\n`;
    md += `title: "${titleRaw}"\n`;
    md += `source: "${window.location.href}"\n`;
    md += `exported: ${dateStr}\n`;
    md += `total_turns: ${targetTurns.length}\n`;
    md += `algorithm: "MinHash-Bayesian-Convergence"\n`;
    md += `---\n\n`;

    targetTurns.forEach((turn, idx) => {
        md += `# ${turn.role} — Turn ${idx + 1}\n\n`;
        md += `${turn.content}\n\n`;
        md += `---\n\n`;
    });

    return {
        platform: platform,
        filename: `${title}${modeSuffix}-${Date.now()}.md`,
        content: md
    };
}
