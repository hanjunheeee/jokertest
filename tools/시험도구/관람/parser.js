'use strict';

// 관람 모드 마크다운 스토리 파서 파일
// director.js·start.js·check-shell.js가 부름 — 마크다운 안 스토리 JSON 블록을 꺼내 검사 뒤 번호순 정렬
const fs = require('node:fs');
const path = require('node:path');

const FENCE_RE = /```([^\r\n]*)\r?\n([\s\S]*?)```/g;
const REQUIRED_KEYS = ['id', 'title', 'playerCount', 'roles', 'scenes'];

// 마크다운에서 스토리 JSON 블록 고르기 — 전용 표시(theater-story) 우선, 없으면 scenes·playerCount 든 json 블록
function extractStoryJson(markdownText) {
    const blocks = [];
    FENCE_RE.lastIndex = 0;
    let m;
    while ((m = FENCE_RE.exec(markdownText)) !== null) {
        blocks.push({ info: m[1].trim().toLowerCase(), body: m[2].trim() });
    }
    const tagged = blocks.find((b) => b.info === 'theater-story' || (b.info.startsWith('json') && b.info.includes('theater-story')));
    if (tagged) return tagged.body;
    const fallback = blocks.find((b) => b.info === 'json' && b.body.includes('"scenes"') && b.body.includes('"playerCount"'));
    return fallback ? fallback.body : null;
}

// 파싱한 스토리 필수 값 검사 — 잘못된 대본은 실행 전에 막기
function validateStory(story, filePath) {
    if (!story || typeof story !== 'object' || Array.isArray(story)) {
        throw new Error(`스토리 JSON이 객체가 아님: ${filePath}`);
    }
    for (const key of REQUIRED_KEYS) {
        if (story[key] === undefined || story[key] === null) {
            throw new Error(`스토리 필수 값(${key}) 없음: ${filePath}`);
        }
    }
    const id = String(story.id).trim();
    if (!id) throw new Error(`스토리 id가 비었음: ${filePath}`);
    if (typeof story.title !== 'string' || !story.title.trim()) {
        throw new Error(`스토리 title이 비었음: ${filePath}`);
    }
    const playerCount = Number(story.playerCount);
    if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > 10) {
        throw new Error(`스토리 playerCount는 1~10 정수여야 함 (받음 ${story.playerCount}): ${filePath}`);
    }
    const validRoles = Array.isArray(story.roles)
        ? story.roles.length > 0
        : (typeof story.roles === 'object' && Object.keys(story.roles).length > 0);
    if (!validRoles) throw new Error(`스토리 roles가 비었음: ${filePath}`);
    if (!Array.isArray(story.scenes) || story.scenes.length === 0) {
        throw new Error(`스토리 scenes 배열이 비었음: ${filePath}`);
    }
    return {
        ...story,
        id,
        title: story.title.trim(),
        playerCount,
    };
}

// 마크다운 글 하나에서 스토리 객체 꺼내기
function parseStoryMarkdown(markdownText, filePath = '<inline>') {
    if (typeof markdownText !== 'string') throw new Error(`마크다운 글이 아님: ${filePath}`);
    const rawJson = extractStoryJson(markdownText);
    if (!rawJson) throw new Error(`스토리 JSON 블록 못 찾음: ${filePath}`);
    let parsed;
    try {
        parsed = JSON.parse(rawJson);
    } catch (error) {
        throw new Error(`스토리 JSON 문법 오류(${filePath}): ${error.message}`);
    }
    return validateStory(parsed, filePath);
}

// 폴더 안 스토리 마크다운 전부 읽어 id 순 정렬 — 안내용 README·밑줄 파일은 스토리 블록 없으면 건너뜀
function loadStories(dir) {
    if (!dir || !fs.existsSync(dir)) throw new Error(`스토리 폴더 없음: ${dir}`);
    const entries = fs.readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.md'))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));

    const stories = [];
    const seenIds = new Set();
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const text = fs.readFileSync(fullPath, 'utf8');
        const isMeta = entry.name.toLowerCase() === 'readme.md' || entry.name.startsWith('_');
        if (isMeta && !extractStoryJson(text)) continue;
        const story = parseStoryMarkdown(text, fullPath);
        if (seenIds.has(story.id)) throw new Error(`스토리 id 중복(${story.id}): ${fullPath}`);
        seenIds.add(story.id);
        stories.push(story);
    }
    return stories.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

module.exports = { loadStories, parseStoryMarkdown };
