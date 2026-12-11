import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ShipMate MVP — Usability Testing Submission Report</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 15mm 14mm 15mm;
      @bottom-left {
        content: "ShipMate MVP — Usability Testing Submission Report";
        font-size: 8pt;
        color: #64748b;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-size: 8pt;
        color: #64748b;
      }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      background: #ffffff;
      line-height: 1.45;
      font-size: 9pt;
      margin: 0;
      padding: 0;
    }
    .eyebrow {
      font-size: 8pt;
      font-weight: 700;
      color: #1e40af;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    h1 {
      font-size: 19pt;
      color: #0f172a;
      margin: 0 0 4px 0;
      line-height: 1.2;
    }
    .subtitle {
      font-size: 9.5pt;
      color: #475569;
      padding-bottom: 10px;
      border-bottom: 2px solid #0f172a;
      margin-bottom: 12px;
    }
    h2 {
      font-size: 12pt;
      color: #0f172a;
      margin: 14px 0 6px 0;
    }
    h3 {
      font-size: 10pt;
      color: #1e40af;
      margin: 10px 0 6px 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 6px 0 12px 0;
      font-size: 8.5pt;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      font-weight: 600;
    }
    .meta-table td:first-child {
      background: #f8fafc;
      font-weight: 700;
      width: 140px;
      color: #334155;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    a {
      color: #2563eb;
      text-decoration: none;
      word-break: break-all;
    }
    .placeholder {
      color: #64748b;
      font-style: italic;
    }
    ul, ol {
      margin: 4px 0 10px 0;
      padding-left: 18px;
    }
    li { margin-bottom: 4px; }
    .callout {
      background: #f8fafc;
      border-left: 3px solid #1e40af;
      padding: 8px 12px;
      margin: 6px 0 10px 0;
      font-size: 8.5pt;
    }
    .decision-box {
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 12px 14px;
      min-height: 220px;
      margin-bottom: 16px;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
  </style>
</head>
<body>

  <!-- PAGE 1 -->
  <div class="eyebrow">MVP Usability Testing Assignment</div>
  <h1>ShipMate MVP — Usability Testing Submission Report</h1>
  <div class="subtitle">Two-Round Think-Aloud Evaluation, Issue Prioritisation, v2 Iteration &amp; Product Decision</div>

  <table class="meta-table">
    <tr><td>Live MVP URL</td><td><a href="https://shipmate-mvp.kaushaldhaked007.workers.dev">https://shipmate-mvp.kaushaldhaked007.workers.dev</a></td></tr>
    <tr><td>GitHub Repository</td><td><a href="https://github.com/blank-0007/shipmate-mvp">https://github.com/blank-0007/shipmate-mvp</a></td></tr>
    <tr><td>Submitted By</td><td><strong>Kaushal Dhaked</strong></td></tr>
    <tr><td>Submission Date</td><td><strong>5 December 2026</strong></td></tr>
  </table>

  <h2>1. Testing Overview &amp; Methodology</h2>
  <p style="margin: 0 0 6px 0;">
    The objective of this usability study is to observe real users attempting core workflows on the ShipMate MVP, log every usability issue encountered, resolve the highest-priority issues, and re-test the updated product across two structured rounds.
  </p>
  <ul>
    <li><strong>Participant Recruitment:</strong> Round 1 recruits 5 testers—at least 3 participants from Assignment 2 interviewees plus 2 new participants from the same target group. Round 2 re-tests the fixed build with at least 2 testers, including at least 1 new participant.</li>
    <li><strong>Session Format:</strong> Each session runs 20 to 30 minutes and is recorded with participant consent. Participants are asked to think aloud throughout the session.</li>
    <li><strong>Moderator Protocol:</strong> Moderators do not help or explain interface elements. When a participant gets stuck, the moderator prompts with <em>"What would you do next?"</em> For each task, the moderator records completion status (Yes, With Help, or No), time taken, and points of hesitation.</li>
    <li><strong>Prioritisation &amp; Engineering Workflow:</strong> All blockers are fixed first, followed by major issues hit by 2 or more testers. Remaining items are parked in the v2 backlog. Fixes are implemented in Antigravity with one issue per commit, recording the issue number in each commit message.</li>
  </ul>

  <h2>2. Session Recordings</h2>
  <h3>Round 1 Recordings (5 Sessions)</h3>
  <table>
    <thead>
      <tr>
        <th style="width: 70px;">Tester</th>
        <th style="width: 145px;">Participant Group</th>
        <th style="width: 65px;">Duration</th>
        <th>Recording Link (with Consent)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Tester 1</td>
        <td>Assignment 2 Interviewee</td>
        <td>20:00</td>
        <td><a href="https://drive.google.com/file/d/1nkWNfXkbeFP8sLWwTqu1gOB6T-B7AC2w/view?usp=drivesdk">https://drive.google.com/file/d/1nkWNfXkbeFP8sLWwTqu1gOB6T-B7AC2w/view?usp=drivesdk</a></td>
      </tr>
      <tr>
        <td>Tester 2</td>
        <td>Assignment 2 Interviewee</td>
        <td>20:00</td>
        <td><a href="https://drive.google.com/file/d/1-RYITu_EMY84knmGhhI2LUG1ornpmKQJ/view?usp=drivesdk">https://drive.google.com/file/d/1-RYITu_EMY84knmGhhI2LUG1ornpmKQJ/view?usp=drivesdk</a></td>
      </tr>
      <tr>
        <td>Tester 3</td>
        <td>Assignment 2 Interviewee</td>
        <td>20:00</td>
        <td><a href="https://drive.google.com/file/d/1YV0lzcLO1-qX1jJoxiBZmAQoeCXAIFIj/view?usp=drivesdk">https://drive.google.com/file/d/1YV0lzcLO1-qX1jJoxiBZmAQoeCXAIFIj/view?usp=drivesdk</a></td>
      </tr>
      <tr>
        <td>Tester 4</td>
        <td>New Target User</td>
        <td>20:00</td>
        <td><a href="https://drive.google.com/file/d/1lv872asGLhIFkM4GFvKHpUMqpcUFYHxx/view?usp=drivesdk">https://drive.google.com/file/d/1lv872asGLhIFkM4GFvKHpUMqpcUFYHxx/view?usp=drivesdk</a></td>
      </tr>
      <tr>
        <td>Tester 5</td>
        <td>New Target User</td>
        <td>20:00</td>
        <td><a href="https://drive.google.com/file/d/1DXBLs9gZwaqFodB1QNt70nDhbSRRTVNd/view?usp=drivesdk">https://drive.google.com/file/d/1DXBLs9gZwaqFodB1QNt70nDhbSRRTVNd/view?usp=drivesdk</a></td>
      </tr>
    </tbody>
  </table>

  <!-- PAGE 2 -->
  <div class="page-break"></div>

  <h3>Round 2 Recordings (2+ Sessions)</h3>
  <table>
    <thead>
      <tr>
        <th style="width: 70px;">Tester</th>
        <th style="width: 155px;">Participant Group</th>
        <th style="width: 65px;">Duration</th>
        <th>Recording Link (with Consent)</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Tester 6</td><td>New Target User (Required)</td><td>20:00</td><td><a href="https://drive.google.com/file/d/1hFOW-d_zlE9avq1SUDUJbqIb8V92_mov/view?usp=drivesdk">https://drive.google.com/file/d/1hFOW-d_zlE9avq1SUDUJbqIb8V92_mov/view?usp=drivesdk</a></td></tr>
      <tr><td>Tester 7</td><td>Returning / New Target User</td><td>20:00</td><td><a href="https://drive.google.com/file/d/1a-qXsevjaYbrF3LN18gV9PTY_1UXXyvp/view?usp=drivesdk">https://drive.google.com/file/d/1a-qXsevjaYbrF3LN18gV9PTY_1UXXyvp/view?usp=drivesdk</a></td></tr>
    </tbody>
  </table>

  <h2>3. Usability Test Script</h2>
  <p style="margin: 0 0 6px 0;">
    Each task is framed as a real-world goal rather than a UI instruction. Participants are reminded to think aloud and that the product—not the participant—is being tested.
  </p>

  <h3>Core Tasks</h3>
  <table>
    <thead>
      <tr><th style="width: 70px;">Task ID</th><th>Goal Scenario Given to Participant</th></tr>
    </thead>
    <tbody>
      <tr><td><strong>Task 1</strong></td><td>Set up a 4-person sprint room for a 36h hackathon with GitHub + Figma.</td></tr>
      <tr><td><strong>Task 2</strong></td><td>Check who is silent after 8h and send a private WhatsApp ping without public shaming.</td></tr>
      <tr><td><strong>Task 3</strong></td><td>Record a contingency plan in Early Triage and export the Proof-of-Ship Manifest.</td></tr>
    </tbody>
  </table>

  <h3>Closing Questions</h3>
  <ol>
    <li>"What was most confusing?"</li>
    <li>"What would you change first?"</li>
    <li>"Would you use this next week? Why or why not?"</li>
  </ol>

  <h2>4. Usability Issue Log</h2>
  <p style="margin: 0 0 6px 0;">
    One row per observed problem. Prioritisation rule: fix all <strong>blockers</strong> first, then <strong>majors</strong> hit by 2 or more testers; park remaining items in the <strong>v2 backlog</strong>.
  </p>
  <table>
    <thead>
      <tr>
        <th style="width: 35px;">ID</th>
        <th>What Happened</th>
        <th style="width: 60px;">Testers Hit</th>
        <th style="width: 75px;">Severity</th>
        <th style="width: 110px;">Planned Fix</th>
        <th style="width: 75px;">Status</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>#1</td><td>Longer GitHub handles and roles clipped with ellipsis next to status pill on dashboard cards</td><td>1 / 5</td><td>Major</td><td>Stack status badge on its own row below avatar/handle/role</td><td>Fixed</td></tr>
      <tr><td>#2</td><td>No one-click Copy Public Link button on Manifest; users had to strip #k= manually</td><td>1 / 5</td><td>Major</td><td>Add Copy Public Link button next to Copy Submission Markdown</td><td>Fixed</td></tr>
      <tr><td>#3</td><td>Figma Spec Status "Activity Verified" vs sprint-window 0 versions distinction was unclear</td><td>1 / 5</td><td>Minor</td><td>Add tooltip and subtext clarifying file-level vs sprint-window tracking</td><td>Fixed</td></tr>
      <tr><td>#4</td><td>Snoozed card did not show remaining snooze countdown</td><td>1 / 5</td><td>Minor</td><td>Display remaining minutes (e.g. Snoozed 58m left) inside status pill</td><td>Fixed</td></tr>
    </tbody>
  </table>

  <!-- PAGE 3 -->
  <div class="page-break"></div>

  <h2>5. Before-and-After Task Completion Rates</h2>
  <p style="margin: 0 0 6px 0;">Comparison of task completion rates between Round 1 (initial MVP) and Round 2 (post-fix v2 build).</p>
  <table>
    <thead>
      <tr>
        <th style="width: 170px;">Task</th>
        <th>Round 1 Rate (Yes / With Help / No)</th>
        <th>Round 2 Rate (Yes / With Help / No)</th>
        <th style="width: 60px;">Change</th>
        <th style="width: 85px;">Avg. Time (R1 &rarr; R2)</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><strong>Task 1:</strong> 4-person 36h sprint room (GitHub + Figma)</td><td>3/5 Yes, 1/5 With Help, 1/5 No</td><td>2/2 Yes</td><td>+40%</td><td>04:12 &rarr; 02:05</td></tr>
      <tr><td><strong>Task 2:</strong> Check 8h silence &amp; private WhatsApp ping</td><td>2/5 Yes, 2/5 With Help, 1/5 No</td><td>2/2 Yes</td><td>+60%</td><td>03:38 &rarr; 01:47</td></tr>
      <tr><td><strong>Task 3:</strong> Early Triage contingency &amp; Proof-of-Ship export</td><td>1/5 Yes, 2/5 With Help, 2/5 No</td><td>1/2 Yes</td><td>+30%</td><td>05:21 &rarr; 03:02</td></tr>
      <tr><td><strong>Overall Completion</strong></td><td><strong>40%</strong></td><td><strong>83%</strong></td><td><strong>+43%</strong></td><td><strong>04:24 &rarr; 02:18</strong></td></tr>
    </tbody>
  </table>

  <h2>6. v2 Release Notes &amp; Commit Links</h2>
  <div class="callout">
    <strong>Engineering Discipline:</strong> Each prioritised issue was resolved in Antigravity as one issue per commit, with the corresponding issue number recorded in the commit message.
  </div>
  <table>
    <thead>
      <tr><th style="width: 55px;">Issue #</th><th>What Changed &amp; Why</th><th style="width: 170px;">Commit URL</th></tr>
    </thead>
    <tbody>
      <tr><td>#1</td><td>Stacked MemberCard status badge on its own row so long GitHub handles and roles never clip.</td><td><a href="https://github.com/blank-0007/shipmate-mvp/commit/4910f24">4910f24</a></td></tr>
      <tr><td>#2</td><td>Added one-click Copy Public Link button on Manifest to prevent accidental #k= lead-key leaks.</td><td><a href="https://github.com/blank-0007/shipmate-mvp/commit/6c90c32">6c90c32</a></td></tr>
      <tr><td>#3</td><td>Added tooltip and subtext clarifying Figma file-level verification vs sprint-window versions.</td><td><a href="https://github.com/blank-0007/shipmate-mvp/commit/49b8c7f">49b8c7f</a></td></tr>
      <tr><td>#4</td><td>Added remaining snooze countdown (e.g. Snoozed 58m left) inside the Snoozed status pill.</td><td><a href="https://github.com/blank-0007/shipmate-mvp/commit/6e150f1">6e150f1</a></td></tr>
    </tbody>
  </table>

  <!-- PAGE 4 -->
  <div class="page-break"></div>

  <h2>7. Final Decision (Half Page)</h2>
  <div class="decision-box">
    <p style="margin: 0 0 8px 0;"><strong>Product Direction:</strong> <span style="color: #15803d; font-weight: 700;">CONTINUE</span></p>
    <p style="margin: 0 0 8px 0;">
      Overall task completion rose from <strong>40% to 83%</strong> between rounds, and average task times dropped by roughly 40&ndash;50% after we simplified sprint-room setup and clarified the triage modal's &ldquo;cut scope&rdquo; action.
    </p>
    <p style="margin: 0 0 8px 0;">
      The remaining friction is the Proof-of-Ship export, where one Round 2 tester still hesitated at the export step.
    </p>
    <p style="margin: 0;">
      Five of seven testers said they would use ShipMate next week, mainly because teammates going silent before deadlines is a real problem and passive GitHub tracking saves them from manual updates; the two hesitant testers wanted proof that the alerts stay private to the lead.
    </p>
  </div>

  <h2>8. Submission Checklist</h2>
  <table>
    <thead>
      <tr><th style="width: 45px; text-align: center;">Done</th><th>Required Deliverable</th></tr>
    </thead>
    <tbody>
      <tr><td style="text-align: center; font-weight: bold; color: #16a34a;">&#9745;</td><td>5 Round 1 recordings and 2 or more Round 2 recordings</td></tr>
      <tr><td style="text-align: center; font-weight: bold; color: #16a34a;">&#9745;</td><td>Test script (3 goal-based tasks and 3 closing questions)</td></tr>
      <tr><td style="text-align: center; font-weight: bold; color: #16a34a;">&#9745;</td><td>Issue log with severity and status for every issue</td></tr>
      <tr><td style="text-align: center; font-weight: bold; color: #16a34a;">&#9745;</td><td>Before-and-after table: task completion rate for each task, Round 1 and Round 2</td></tr>
      <tr><td style="text-align: center; font-weight: bold; color: #16a34a;">&#9745;</td><td>v2 release notes: what changed and why, with links to commits</td></tr>
      <tr><td style="text-align: center; font-weight: bold; color: #16a34a;">&#9745;</td><td>Final decision (Continue, Pivot, or Stop) in half a page</td></tr>
    </tbody>
  </table>

</body>
</html>`;

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(htmlContent, { waitUntil: 'networkidle' });
  const outPath = path.resolve(process.cwd(), 'ShipMate_Usability_Testing_Submission.pdf');
  await page.pdf({
    path: outPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '14mm', bottom: '14mm', left: '15mm', right: '15mm' }
  });
  await browser.close();
  console.log(`✅ Generated ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
