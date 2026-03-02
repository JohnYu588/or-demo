/**
 * 智能体派生器
 * 
 * 在独立的 git worktree 中运行智能体
 * 支持两种模式：
 * - tmux 模式：需要 tmux 安装，支持中途干预
 * - 简化模式：后台进程，无需 tmux
 */

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { existsSync, writeFileSync } from 'fs';

const execAsync = promisify(exec);

// 检测是否安装了 tmux
let tmuxAvailable = null;
async function checkTmux() {
  if (tmuxAvailable !== null) return tmuxAvailable;
  try {
    await execAsync('tmux -V');
    tmuxAvailable = true;
  } catch (e) {
    tmuxAvailable = false;
  }
  return tmuxAvailable;
}

/**
 * 创建 git worktree
 */
async function createWorktree(worktreePath, branch) {
  try {
    // 检查 worktree 是否已存在
    await execAsync(`git worktree list | grep ${worktreePath}`);
    console.log(`[AgentSpawner] worktree ${worktreePath} 已存在`);
  } catch (e) {
    // 创建新的 worktree
    console.log(`[AgentSpawner] 创建 worktree: ${worktreePath}`);
    // 基于当前 HEAD 派生分支，避免依赖 origin/main
    await execAsync(`git worktree add ${worktreePath} -b ${branch} HEAD`);
  }
}

/**
 * 派生智能体到独立环境
 */
export async function spawnAgent(config) {
  const { type, task, worktree, tmuxSession, prompt, retryCount = 0 } = config;
  
  console.log(`[AgentSpawner] 派生 ${type} 智能体到 ${worktree}`);
  
  // Step 1: 创建 git worktree
  await createWorktree(worktree, task.branch);
  
  // Step 2: 启动智能体 (tmux 模式或简化模式)
  const hasTmux = await checkTmux();
  if (hasTmux) {
    await startTmuxSession(tmuxSession, worktree, type, prompt);
  } else {
    console.log('[AgentSpawner] ⚠️  tmux 未安装，使用简化模式 (后台进程)');
    await startBackgroundProcess(tmuxSession, worktree, type, prompt);
  }
  
  return {
    id: task.id,
    type,
    tmuxSession,
    worktree,
    branch: task.branch,
    status: 'running',
    mode: hasTmux ? 'tmux' : 'background'
  };
}

/**
 * 获取智能体启动脚本
 */
function getAgentScript(agentType) {
  const scripts = {
    'codex': 'codex-agent run --model gpt-5.3-codex --level high',
    'claude-code': 'claude-code --model claude-sonnet-4',
    'gemini': 'gemini-agent run --model gemini-2.0'
  };
  
  return scripts[agentType] || scripts['codex'];
}

/**
 * 启动 tmux 会话运行智能体
 */
async function startTmuxSession(sessionName, worktreePath, agentType, prompt) {
  const agentScript = getAgentScript(agentType);
  
  console.log(`[AgentSpawner] 启动 tmux 会话：${sessionName}`);
  
  // 创建 tmux 会话
  await execAsync(`tmux new-session -d -s "${sessionName}" -c "${worktreePath}" "${agentScript}"`);
  
  // 如果有自定义提示词，发送到会话
  if (prompt) {
    await sendToTmux(sessionName, prompt);
  }
}

/**
 * 启动后台进程运行智能体 (简化模式，无需 tmux)
 */
async function startBackgroundProcess(sessionName, worktreePath, agentType, prompt) {
  const agentScript = getAgentScript(agentType);
  const pidFile = `.clawdbot/pids/${sessionName}.pid`;
  
  console.log(`[AgentSpawner] 启动后台进程：${sessionName}`);
  
  // 创建 PID 目录
  await execAsync(`mkdir -p .clawdbot/pids`);
  
  // 启动后台进程
  const child = spawn(agentScript, {
    cwd: worktreePath,
    shell: true,
    detached: true,
    stdio: 'ignore'
  });
  
  // 保存 PID
  writeFileSync(pidFile, child.pid.toString());
  console.log(`[AgentSpawner] 进程 PID: ${child.pid}, 保存到 ${pidFile}`);
  
  // 如果有提示词，写入文件供智能体读取
  if (prompt) {
    writeFileSync(`${worktreePath}/.prompt`, prompt);
  }
  
  child.unref(); // 允许父进程退出
}

/**
 * 向 tmux 会话发送指令 (用于中途干预)
 */
export async function sendToTmux(sessionName, message) {
  console.log(`[AgentSpawner] 向 ${sessionName} 发送指令`);
  await execAsync(`tmux send-keys -t ${sessionName} "${message}" Enter`);
}

/**
 * 检查会话是否存活 (tmux 或后台进程)
 */
export async function isSessionAlive(sessionName) {
  const hasTmux = await checkTmux();
  
  if (hasTmux) {
    try {
      await execAsync(`tmux has-session -t ${sessionName}`);
      return true;
    } catch (e) {
      return false;
    }
  } else {
    // 检查后台进程 PID 文件
    const pidFile = `.clawdbot/pids/${sessionName}.pid`;
    try {
      const { execSync } = require('child_process');
      const pid = require('fs').readFileSync(pidFile, 'utf-8').trim();
      execSync(`kill -0 ${pid} 2>/dev/null`);
      return true;
    } catch (e) {
      return false;
    }
  }
}

/**
 * 终止会话 (tmux 或后台进程)
 */
export async function killSession(sessionName) {
  const hasTmux = await checkTmux();
  
  if (hasTmux) {
    await execAsync(`tmux kill-session -t ${sessionName}`);
  } else {
    const pidFile = `.clawdbot/pids/${sessionName}.pid`;
    try {
      const { execSync } = require('child_process');
      const pid = require('fs').readFileSync(pidFile, 'utf-8').trim();
      execSync(`kill ${pid} 2>/dev/null`);
      require('fs').unlinkSync(pidFile);
    } catch (e) {
      console.log(`[AgentSpawner] 终止进程失败：${e.message}`);
    }
  }
}
