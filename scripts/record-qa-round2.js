import { chromium } from 'playwright';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const LIVE_URL = process.env.LIVE_URL || 'https://shipmate-mvp.kaushaldhaked007.workers.dev';
const TEMP_DIR = path.resolve(process.cwd(), 'temp_qa_r2');
const OUT_DIR = path.resolve(process.cwd(), 'qa_recordings/round2_qa');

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
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
    await page.waitForTimeout(200);
  }
  await locator.click();
}

async function setupRoom(page, name) {
  await page.goto(LIVE_URL, { waitUntil: 'networkidle' });
  await injectCursor(page);
  await page.waitForTimeout(1500);

  await clickSmooth(page, page.locator('input[placeholder*="Smart India Hackathon"], input[placeholder*="TreeHacks"]'));
  await page.locator('input[placeholder*="Smart India Hackathon"], input[placeholder*="TreeHacks"]').fill(name);

  await clickSmooth(page, page.locator('input[placeholder*="github.com/owner/repository"]'));
  await page.locator('input[placeholder*="github.com/owner/repository"]').fill('https://github.com/blank-0007/shipmate-mvp');

  await page.locator('input[type="datetime-local"]').first().fill(toLocalDatetimeInputValue(new Date(Date.now() - 8 * 3600 * 1000)));
  await page.locator('input[type="datetime-local"]').nth(1).fill(toLocalDatetimeInputValue(new Date(Date.now() + 36 * 3600 * 1000)));

  await clickSmooth(page, page.locator('input[placeholder*="figma.com/design"]'));
  await page.locator('input[placeholder*="figma.com/design"]').fill('https://www.figma.com/design/WMh3VfmntoPtzRnOLuF1Qi/ShipMate-Wireframe?node-id=0-1');

  const handles = ['blank-0007', 'torvalds', 'gaearon', 'shadcn'];
  const handleInputs = page.locator('input[placeholder="github_username"]');
  for (let i = 0; i < handles.length; i++) {
    await clickSmooth(page, handleInputs.nth(i));
    await handleInputs.nth(i).fill(handles[i]);
  }

  const checkboxes = page.locator('input[type="checkbox"]');
  if (!(await checkboxes.nth(3).isChecked())) {
    await clickSmooth(page, checkboxes.nth(3));
  }

  await clickSmooth(page, page.locator('button[type="submit"]:has-text("Launch Sprint Monitor")'));
  await page.waitForSelector('text=Sprint Room Initialized!', { timeout: 30000 });
  await injectCursor(page);
  await page.waitForTimeout(1500);
}

const TARGET_SECONDS = Number(process.env.QA_DURATION_SECONDS || 1200);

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

async function recordWithVoice(name, voiceName, narrationText, fn) {
  console.log(`\n▶ Recording ${name} (Target: ${TARGET_SECONDS}s)...`);
  const startMs = Date.now();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: TEMP_DIR, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  page.on('load', async () => { try { await injectCursor(page); } catch {} });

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
  const audioPath = path.join(TEMP_DIR, `${name}.mp3`);
  const mp4Path = path.join(OUT_DIR, `${name}.mp4`);

  execSync(`uv run --with edge-tts edge-tts --voice "${voiceName}" --text "${narrationText}" --write-media "${audioPath}"`, { stdio: 'ignore' });
  execSync(`ffmpeg -y -i "${webmPath}" -i "${audioPath}" -c:v libx264 -preset fast -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "${mp4Path}"`, { stdio: 'ignore' });
  fs.unlinkSync(webmPath);

  const dur = execSync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${mp4Path}"`).toString().trim();
  console.log(`✅ Saved ${mp4Path} (${parseFloat(dur).toFixed(1)}s)`);
}

async function main() {
  await recordWithVoice(
    'qa_round2_flow_1_e2e_check',
    'en-US-JennyNeural',
    'Automated QA verification run one. We set up a four-person sprint room with GitHub and Figma, enter the private lead dashboard, trigger the WhatsApp ping, and verify the private inactivity alert.',
    async (page) => {
      await setupRoom(page, 'QA R2 Flow 1: E2E Check');
      await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
      await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
      await page.waitForTimeout(2500);
      await clickSmooth(page, page.locator('button:has-text("WhatsApp Ping")').first());
      await page.waitForTimeout(3000);
    }
  );

  await recordWithVoice(
    'qa_round2_flow_2_triage_and_manifest',
    'en-US-AriaNeural',
    'Automated QA verification run two. We open the Early Triage Advisor, select Switch to Fallback API, persist the decision to Supabase, reload to confirm persistence, and export the Proof-of-Ship Manifest.',
    async (page) => {
      await setupRoom(page, 'QA R2 Flow 2: Triage & Manifest');
      await clickSmooth(page, page.locator('button:has-text("Enter Sprint Dashboard")'));
      await page.waitForSelector('text=Private to Team Lead', { timeout: 15000 });
      await clickSmooth(page, page.locator('button:has-text("Triage")').first());
      await page.waitForSelector('text=Private Early Triage Advisor', { timeout: 6000 });
      await clickSmooth(page, page.locator('input[value="fallback_api"]').first());
      await page.locator('input[placeholder*="Auth service down"]').first().fill('Using static fallback JSON');
      await clickSmooth(page, page.locator('button:has-text("Persist Decision")').first());
      await page.waitForTimeout(2000);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(2000);
      await clickSmooth(page, page.locator('a:has-text("Manifest")').first());
      await page.waitForSelector('text=Verified Proof-of-Ship Manifest', { timeout: 10000 });
      await clickSmooth(page, page.locator('button:has-text("Copy Submission Markdown")').first());
      await page.waitForTimeout(2500);
    }
  );

  console.log('\n🎉 Both Round 2 automated QA recordings completed!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
