import { chromium } from 'playwright';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const LIVE_URL = process.env.LIVE_URL || 'https://shipmate-mvp.kaushaldhaked007.workers.dev';
const TEMP_DIR = path.resolve(process.cwd(), 'temp_qa_videos');
const OUT_DIR = path.resolve(process.cwd(), 'qa_recordings');

fs.mkdirSync(TEMP_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function toLocalDatetimeInputValue(date) {
  const d = new Date(date);
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

async function injectCursor(page) {
  await page.evaluate(() => {
    if (document.getElementById('playwright-cursor')) return;
    const cursor = document.createElement('div');
    cursor.id = 'playwright-cursor';
    cursor.style.cssText = [
      'position:fixed',
      'width:22px',
      'height:22px',
      'border-radius:50%',
      'border:2px solid rgba(16,185,129,0.95)',
      'background:rgba(16,185,129,0.35)',
      'pointer-events:none',
      'z-index:9999999',
      'transform:translate(-50%,-50%)',
      'transition:transform 0.08s ease-out',
      'left:640px',
      'top:360px',
    ].join(';');
    document.body.appendChild(cursor);
    window.addEventListener('mousemove', (e) => {
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    });
  });
}

async function clickSmooth(page, locator) {
  const box = await locator.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
    await page.waitForTimeout(150);
  }
  await locator.click();
}

async function setupRoom(page, { name, handles, startHoursAgo = 8, designerIndex = 3 }) {
  page.on('response', async (res) => {
    if (res.url().includes('/api/')) {
      console.log(`  [API] ${res.status()} ${res.url()}`);
      if (res.status() >= 400) {
        console.log('  [API ERROR BODY]', await res.text().catch(() => ''));
      }
    }
  });
  await page.goto(LIVE_URL, { waitUntil: 'networkidle' });
  await injectCursor(page);
  await page.waitForTimeout(1000);

  const hackathonInput = page.locator('input[placeholder*="Smart India Hackathon"], input[placeholder*="TreeHacks"]');
  await clickSmooth(page, hackathonInput);
  await hackathonInput.fill(name);

  const repoInput = page.locator('input[placeholder*="github.com/owner/repository"]');
  await clickSmooth(page, repoInput);
  await repoInput.fill('https://github.com/blank-0007/shipmate-mvp');

  const sprintStart = page.locator('input[type="datetime-local"]').first();
  await sprintStart.fill(toLocalDatetimeInputValue(new Date(Date.now() - startHoursAgo * 3600 * 1000)));

  const deadline = page.locator('input[type="datetime-local"]').nth(1);
  await deadline.fill(toLocalDatetimeInputValue(new Date(Date.now() + 36 * 3600 * 1000)));

  const figmaInput = page.locator('input[placeholder*="figma.com/design"]');
  await clickSmooth(page, figmaInput);
  await figmaInput.fill('https://www.figma.com/design/WMh3VfmntoPtzRnOLuF1Qi/ShipMate-Wireframe?node-id=0-1');

  const handleInputs = page.locator('input[placeholder="github_username"]');
  for (let i = 0; i < handles.length; i++) {
    await clickSmooth(page, handleInputs.nth(i));
    await handleInputs.nth(i).fill(handles[i]);
  }

  const checkboxes = page.locator('input[type="checkbox"]');
  if (!(await checkboxes.nth(designerIndex).isChecked())) {
    await clickSmooth(page, checkboxes.nth(designerIndex));
  }

  const submitBtn = page.locator('button[type="submit"]:has-text("Launch Sprint Monitor")');
  await clickSmooth(page, submitBtn);

  await page.waitForSelector('text=Sprint Room Initialized!', { timeout: 30000 });
  await injectCursor(page);
  await page.waitForTimeout(1200);
}

const TARGET_SECONDS = Number(process.env.QA_DURATION_SECONDS || 1200); // 20 minutes default

async function padToDuration(page, startMs, targetSeconds = TARGET_SECONDS) {
  const targetMs = targetSeconds * 1000;
  while (Date.now() - startMs < targetMs) {
    const remaining = targetMs - (Date.now() - startMs);
    const step = Math.min(30000, remaining);
    await page.waitForTimeout(step);
    if (Date.now() - startMs < targetMs) {
      await page.evaluate(() => window.scrollBy({ top: 120, behavior: 'smooth' })).catch(() => {});
      await page.waitForTimeout(1000);
      await page.evaluate(() => window.scrollBy({ top: -120, behavior: 'smooth' })).catch(() => {});
    }
  }
}

async function recordScenario(name, fn) {
  if (process.env.QA_ONLY && process.env.QA_ONLY !== name) {
    return;
  }
  console.log(`\n▶ Recording QA Scenario: ${name} (Target: ${TARGET_SECONDS}s)`);
  const startMs = Date.now();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: TEMP_DIR, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  page.on('load', async () => {
    try { await injectCursor(page); } catch {}
  });

  try {
    await fn(page);
    await padToDuration(page, startMs, TARGET_SECONDS);
  } finally {
    await context.close();
    await browser.close();
  }

  const files = fs.readdirSync(TEMP_DIR).filter((f) => f.endsWith('.webm'));
  files.sort((a, b) => fs.statSync(path.join(TEMP_DIR, b)).mtimeMs - fs.statSync(path.join(TEMP_DIR, a)).mtimeMs);
  const webmPath = path.join(TEMP_DIR, files[0]);
  const mp4Path = path.join(OUT_DIR, `${name}.mp4`);

  execSync(`ffmpeg -y -i "${webmPath}" -c:v libx264 -preset fast -pix_fmt yuv420p -movflags +faststart "${mp4Path}"`, {
    stdio: 'ignore',
  });
  fs.unlinkSync(webmPath);

  const dur = execSync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${mp4Path}"`)
    .toString()
    .trim();
  console.log(`✅ Saved ${mp4Path} (${parseFloat(dur).toFixed(1)}s)`);
}

async function main() {
  // 1. Standard sprint + private alert + WhatsApp ping
  await recordScenario('qa_flow_1_standard_sprint', async (page) => {
    await setupRoom(page, {
      name: 'QA Flow 1: Standard Sprint',
      handles: ['blank-0007', 'torvalds', 'gaearon', 'shadcn'],
    });
    await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
    await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
    await page.waitForTimeout(2000);
    await clickSmooth(page, page.locator('button:has-text("WhatsApp Ping")').first());
    await page.waitForTimeout(2000);
  });

  // 2. Designer credit & Figma verification
  await recordScenario('qa_flow_2_designer_credit', async (page) => {
    await setupRoom(page, {
      name: 'QA Flow 2: Designer Credit',
      handles: ['blank-0007', 'torvalds', 'gaearon', 'shadcn'],
    });
    await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
    await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
    await page.waitForTimeout(1500);
    await clickSmooth(page, page.locator('a:has-text("Manifest")').first());
    await page.waitForSelector('text=Verified Proof-of-Ship Manifest', { timeout: 10000 });
    await page.evaluate(() => window.scrollBy({ top: 250, behavior: 'smooth' }));
    await page.waitForTimeout(2500);
  });

  // 3. Triage [B] Cut Feature Scope + reload persistence
  await recordScenario('qa_flow_3_triage_cut_scope', async (page) => {
    await setupRoom(page, {
      name: 'QA Flow 3: Cut Scope Triage',
      handles: ['blank-0007', 'torvalds', 'gaearon', 'shadcn'],
    });
    await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
    await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
    await clickSmooth(page, page.locator('button:has-text("Triage")').first());
    await page.waitForSelector('text=Private Early Triage Advisor', { timeout: 6000 });
    await clickSmooth(page, page.locator('input[value="cut_scope"]').first());
    const note = page.locator('input[placeholder*="Auth service down"]').first();
    await clickSmooth(page, note);
    await note.fill('Cutting OAuth integration for MVP');
    await clickSmooth(page, page.locator('button:has-text("Persist Decision")').first());
    await page.waitForTimeout(2000);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
  });

  // 4. Triage [C] Snooze 1 Hour
  await recordScenario('qa_flow_4_triage_snooze', async (page) => {
    await setupRoom(page, {
      name: 'QA Flow 4: Snooze Triage',
      handles: ['blank-0007', 'torvalds', 'gaearon', 'shadcn'],
    });
    await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
    await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
    await clickSmooth(page, page.locator('button:has-text("Triage")').first());
    await page.waitForSelector('text=Private Early Triage Advisor', { timeout: 6000 });
    await clickSmooth(page, page.locator('input[value="snoozed"]').first());
    const note = page.locator('input[placeholder*="Auth service down"]').first();
    await clickSmooth(page, note);
    await note.fill('Teammate commuting, snoozing 1h');
    await clickSmooth(page, page.locator('button:has-text("Persist Decision")').first());
    await page.waitForTimeout(2500);
  });

  // 5. Public view privacy check (strip #k= hash) + Manifest Markdown export
  await recordScenario('qa_flow_5_public_privacy', async (page) => {
    await setupRoom(page, {
      name: 'QA Flow 5: Public Privacy',
      handles: ['blank-0007', 'torvalds', 'gaearon', 'shadcn'],
    });
    await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
    await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
    const publicUrl = page.url().split('#')[0];
    await page.goto(publicUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    await clickSmooth(page, page.locator('a:has-text("Manifest")').first());
    await page.waitForSelector('text=Verified Proof-of-Ship Manifest', { timeout: 10000 });
    await clickSmooth(page, page.locator('button:has-text("Copy Submission Markdown")').first());
    await page.waitForTimeout(2000);
  });

  console.log('\n🎉 All 5 automated QA recordings completed!');
}

main().catch((err) => {
  console.error('❌ QA recording failed:', err);
  process.exit(1);
});
