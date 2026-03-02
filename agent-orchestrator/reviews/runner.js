/**
 * 自动化代码审查运行器
 * 
 * 每个 PR 由三个模型分别审查:
 * - Codex: 边界情况、逻辑错误、缺失的错误处理、竞态条件
 * - Gemini: 安全问题、可扩展性分析
 * - Claude Code: 过度谨慎检查，关注 critical 问题
 */

import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export class ReviewRunner {
  /**
   * 运行三方审查
   */
  async runAllReviews(prNumber, prDiff) {
    console.log(`[ReviewRunner] 开始 PR #${prNumber} 的三方审查`);
    
    const results = await Promise.all([
      this.runCodexReview(prNumber, prDiff),
      this.runGeminiReview(prNumber, prDiff),
      this.runClaudeReview(prNumber, prDiff)
    ]);
    
    const [codex, gemini, claude] = results;
    
    return {
      codex,
      gemini,
      claude,
      allPassed: this.evaluateResults(codex, gemini, claude)
    };
  }

  /**
   * Codex 审查 - 擅长边界情况
   */
  async runCodexReview(prNumber, prDiff) {
    console.log('[ReviewRunner] Codex 审查中...');
    
    const prompt = `
请审查以下 PR 的代码变更，重点关注:
- 逻辑错误
- 缺失的错误处理
- 竞态条件
- 边界情况

PR 变更:
${prDiff}

请以 JSON 格式返回审查结果:
{
  "passed": boolean,
  "criticalIssues": [],
  "suggestions": [],
  "summary": "简要总结"
}
    `.trim();
    
    return await this.runReview('codex', prompt);
  }

  /**
   * Gemini 审查 - 擅长安全与可扩展性
   */
  async runGeminiReview(prNumber, prDiff) {
    console.log('[ReviewRunner] Gemini 审查中...');
    
    const prompt = `
请审查以下 PR 的代码变更，重点关注:
- 安全问题
- 可扩展性
- 性能影响
- 最佳实践

PR 变更:
${prDiff}

请以 JSON 格式返回审查结果:
{
  "passed": boolean,
  "securityIssues": [],
  "scalabilityConcerns": [],
  "suggestions": [],
  "summary": "简要总结"
}
    `.trim();
    
    return await this.runReview('gemini', prompt);
  }

  /**
   * Claude Code 审查 - 过度谨慎，交叉验证
   */
  async runClaudeReview(prNumber, prDiff) {
    console.log('[ReviewRunner] Claude Code 审查中...');
    
    const prompt = `
请审查以下 PR 的代码变更。请特别标注为 "critical" 的问题。

PR 变更:
${prDiff}

请以 JSON 格式返回审查结果:
{
  "passed": boolean,
  "criticalIssues": [],
  "suggestions": [],
  "overengineeringWarnings": [],
  "summary": "简要总结"
}
    `.trim();
    
    return await this.runReview('claude', prompt);
  }

  /**
   * 执行审查 (调用对应 AI)
   */
  async runReview(agent, prompt) {
    // 这里实际调用对应的 AI 服务
    // 简化实现：返回示例结果
    
    return {
      passed: true,
      criticalIssues: [],
      suggestions: ['考虑添加更多单元测试'],
      summary: `${agent.toUpperCase()} 审查通过`
    };
  }

  /**
   * 评估审查结果
   */
  evaluateResults(codex, gemini, claude) {
    // Codex 和 Gemini 必须通过
    if (!codex.passed || !gemini.passed) {
      return false;
    }
    
    // Claude 只关注 critical 问题
    if (claude.criticalIssues && claude.criticalIssues.length > 0) {
      return false;
    }
    
    return true;
  }
}

/**
 * 获取 PR diff
 */
export async function getPRDiff(prNumber) {
  const { stdout } = await execAsync(`gh pr diff ${prNumber}`);
  return stdout;
}

// 导出单例
export const reviewRunner = new ReviewRunner();
