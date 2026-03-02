#!/usr/bin/env node

/**
 * 系统初始化脚本
 */

import { mkdir, writeFile } from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

async function setup() {
  console.log('🚀 开始初始化 Agent Orchestrator 系统...\n');
  
  // 1. 创建必要目录
  console.log('📁 创建目录结构...');
  await mkdir('.clawdbot', { recursive: true });
  await mkdir('worktrees', { recursive: true });
  
  // 2. 初始化任务注册表
  console.log('📋 初始化任务注册表...');
  await writeFile('.clawdbot/active-tasks.json', '[]');
  
  // 3. 创建 .env 示例文件
  console.log('🔐 创建环境配置...');
  await writeFile('.env.example', `
# Telegram 通知配置
TELEGRAM_BOT_TOKEN=your_bot_token_here
TELEGRAM_CHAT_ID=your_chat_id_here

# GitHub 配置 (gh CLI 需要)
GH_TOKEN=your_github_token
  `.trim());
  
  // 4. 检查 gh CLI
  console.log('🔍 检查 GitHub CLI...');
  try {
    await execAsync('gh --version');
    console.log('✅ GitHub CLI 已安装');
  } catch (e) {
    console.log('⚠️  GitHub CLI 未安装，请运行：brew install gh');
  }
  
  // 5. 检查 tmux
  console.log('🔍 检查 tmux...');
  try {
    await execAsync('tmux -V');
    console.log('✅ tmux 已安装');
  } catch (e) {
    console.log('⚠️  tmux 未安装，请运行：brew install tmux');
  }
  
  // 6. 安装依赖
  console.log('📦 安装 npm 依赖...');
  await execAsync('npm install');
  console.log('✅ 依赖安装完成');
  
  console.log('\n✨ 初始化完成!\n');
  console.log('下一步:');
  console.log('1. 复制 .env.example 为 .env 并填写配置');
  console.log('2. 运行 npm run start:orchestrator 启动编排器');
  console.log('3. 查看文档：cat README.md');
}

setup().catch(console.error);
