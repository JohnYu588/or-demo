/**
 * Telegram 通知
 * 
 * 在 PR 就绪时发送通知给用户
 */

import fetch from 'node-fetch';

const TELEGRAM_API = 'https://api.telegram.org/bot';

/**
 * 发送 PR 就绪通知
 */
export async function notifyComplete(task) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  
  if (!token || !chatId) {
    console.log('[Telegram] 未配置 Token 或 ChatId, 跳过通知');
    return;
  }
  
  const message = `
✅ **PR #${task.prNumber} 就绪审查**

📝 ${task.description}

**检查状态:**
${formatChecks(task.checks)}

🔗 查看 PR: https://github.com/your-repo/pull/${task.prNumber}
  `.trim();
  
  await sendMessage(token, chatId, message, 'Markdown');
}

/**
 * 发送一般消息
 */
export async function sendMessage(token, chatId, text, parseMode = 'Markdown') {
  const url = `${TELEGRAM_API}${token}/sendMessage`;
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: parseMode
      })
    });
    
    const result = await response.json();
    
    if (!result.ok) {
      console.error('[Telegram] 发送失败:', result);
    }
    
    return result;
  } catch (e) {
    console.error('[Telegram] 发送异常:', e.message);
  }
}

/**
 * 格式化检查状态
 */
function formatChecks(checks) {
  const items = [
    ['PR 已创建', checks.prCreated],
    ['CI 通过', checks.ciPassed],
    ['Claude 审查', checks.claudeReviewPassed],
    ['Codex 审查', checks.codexReviewPassed],
    ['Gemini 审查', checks.geminiReviewPassed]
  ];
  
  return items.map(([name, passed]) => 
    `${passed ? '✅' : '⏳'} ${name}`
  ).join('\n');
}

/**
 * 发送失败通知
 */
export async function notifyFailure(task, reason) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  
  const message = `
❌ **任务失败通知**

📝 ${task.description}

**失败原因:** ${reason}
**重试次数:** ${task.retryCount}/3

需要人工介入。
  `.trim();
  
  await sendMessage(token, chatId, message, 'Markdown');
}
