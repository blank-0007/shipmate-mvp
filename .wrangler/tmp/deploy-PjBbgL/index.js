var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// server/auth.js
function generateLeadKey() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(generateLeadKey, "generateLeadKey");
async function hashLeadKey(leadKey) {
  const encoder = new TextEncoder();
  const data = encoder.encode(leadKey);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hashLeadKey, "hashLeadKey");
function constantTimeCompare(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
__name(constantTimeCompare, "constantTimeCompare");
async function verifyLeadAuthorization(request, room) {
  if (!room || !room.lead_key_hash) return false;
  const authHeader = request.headers.get("Authorization") || "";
  const match = authHeader.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
  if (!match) return false;
  const providedKey = match[1];
  const providedHash = await hashLeadKey(providedKey);
  return constantTimeCompare(providedHash, room.lead_key_hash);
}
__name(verifyLeadAuthorization, "verifyLeadAuthorization");

// server/supabase.js
function getHeaders(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    "apikey": key,
    "Authorization": `Bearer ${key}`,
    "Content-Type": "application/json",
    "Prefer": "return=representation"
  };
}
__name(getHeaders, "getHeaders");
function cleanBaseUrl(url) {
  return url.replace(/\/+$/, "");
}
__name(cleanBaseUrl, "cleanBaseUrl");
async function createRoomInDb(env, roomData, membersData) {
  const base = cleanBaseUrl(env.SUPABASE_URL);
  const headers = getHeaders(env);
  const roomRes = await fetch(`${base}/rest/v1/sprint_rooms`, {
    method: "POST",
    headers,
    body: JSON.stringify(roomData)
  });
  if (!roomRes.ok) {
    const errText = await roomRes.text();
    throw new Error(`Failed to create sprint room: ${errText}`);
  }
  const [createdRoom] = await roomRes.json();
  let createdMembers = [];
  if (membersData.length > 0) {
    const membersWithRoomId = membersData.map((m) => ({
      ...m,
      room_id: createdRoom.id
    }));
    const memRes = await fetch(`${base}/rest/v1/members`, {
      method: "POST",
      headers,
      body: JSON.stringify(membersWithRoomId)
    });
    if (!memRes.ok) {
      const errText = await memRes.text();
      throw new Error(`Failed to create members: ${errText}`);
    }
    createdMembers = await memRes.json();
  }
  return { room: createdRoom, members: createdMembers };
}
__name(createRoomInDb, "createRoomInDb");
async function getRoomById(env, roomId) {
  const base = cleanBaseUrl(env.SUPABASE_URL);
  const headers = getHeaders(env);
  const res = await fetch(`${base}/rest/v1/sprint_rooms?id=eq.${encodeURIComponent(roomId)}&select=*`, {
    headers
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase query failed: ${errText}`);
  }
  const rooms = await res.json();
  return rooms.length > 0 ? rooms[0] : null;
}
__name(getRoomById, "getRoomById");
async function getMembersByRoomId(env, roomId) {
  const base = cleanBaseUrl(env.SUPABASE_URL);
  const headers = getHeaders(env);
  const res = await fetch(
    `${base}/rest/v1/members?room_id=eq.${encodeURIComponent(roomId)}&select=*&order=created_at.asc`,
    { headers }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch members: ${errText}`);
  }
  return await res.json();
}
__name(getMembersByRoomId, "getMembersByRoomId");
async function getTriageEventsByRoomId(env, roomId) {
  const base = cleanBaseUrl(env.SUPABASE_URL);
  const headers = getHeaders(env);
  const res = await fetch(
    `${base}/rest/v1/triage_events?room_id=eq.${encodeURIComponent(roomId)}&select=*&order=created_at.desc`,
    { headers }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch triage events: ${errText}`);
  }
  return await res.json();
}
__name(getTriageEventsByRoomId, "getTriageEventsByRoomId");
async function recordTriageDecision(env, { roomId, memberId, action, note, snoozedUntil }) {
  const base = cleanBaseUrl(env.SUPABASE_URL);
  const headers = getHeaders(env);
  const updatePayload = {
    triage_status: action,
    triage_note: note || null,
    snoozed_until: snoozedUntil || null
  };
  const memberRes = await fetch(
    `${base}/rest/v1/members?id=eq.${encodeURIComponent(memberId)}&room_id=eq.${encodeURIComponent(roomId)}`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify(updatePayload)
    }
  );
  if (!memberRes.ok) {
    const errText = await memberRes.text();
    throw new Error(`Failed to update member triage status: ${errText}`);
  }
  const [updatedMember] = await memberRes.json();
  const eventPayload = {
    member_id: memberId,
    room_id: roomId,
    action,
    note: note || null
  };
  const eventRes = await fetch(`${base}/rest/v1/triage_events`, {
    method: "POST",
    headers,
    body: JSON.stringify(eventPayload)
  });
  if (!eventRes.ok) {
    const errText = await eventRes.text();
    throw new Error(`Failed to record triage event: ${errText}`);
  }
  const [createdEvent] = await eventRes.json();
  return { member: updatedMember, event: createdEvent };
}
__name(recordTriageDecision, "recordTriageDecision");
async function addMemberAliasInDb(env, { roomId, memberId, alias }) {
  const base = cleanBaseUrl(env.SUPABASE_URL);
  const headers = getHeaders(env);
  const memRes = await fetch(
    `${base}/rest/v1/members?id=eq.${encodeURIComponent(memberId)}&room_id=eq.${encodeURIComponent(roomId)}&select=aliases`,
    { headers }
  );
  if (!memRes.ok) throw new Error("Member not found");
  const [member] = await memRes.json();
  const currentAliases = Array.isArray(member.aliases) ? member.aliases : [];
  const cleanAlias = alias.trim();
  if (!currentAliases.includes(cleanAlias)) {
    currentAliases.push(cleanAlias);
  }
  const patchRes = await fetch(
    `${base}/rest/v1/members?id=eq.${encodeURIComponent(memberId)}&room_id=eq.${encodeURIComponent(roomId)}`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ aliases: currentAliases })
    }
  );
  if (!patchRes.ok) throw new Error("Failed to update member aliases");
  const [updatedMember] = await patchRes.json();
  return updatedMember;
}
__name(addMemberAliasInDb, "addMemberAliasInDb");

// server/github.js
var SAFE_IDENTIFIER = /^[A-Za-z0-9_.-]+$/;
function sanitizeIdentifier(str) {
  if (!str || typeof str !== "string") return null;
  const trimmed = str.trim();
  if (!SAFE_IDENTIFIER.test(trimmed)) return null;
  if (trimmed === "." || trimmed === "..") return null;
  return trimmed;
}
__name(sanitizeIdentifier, "sanitizeIdentifier");
function parseRepoUrl(url) {
  if (!url || typeof url !== "string") return null;
  const clean = url.trim().replace(/\/+$/, "");
  const match = clean.match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/i) || clean.match(/^([^/]+)\/([^/]+)$/);
  if (!match) return null;
  const owner = sanitizeIdentifier(match[1]);
  const repo = sanitizeIdentifier(match[2].replace(/\.git$/, ""));
  if (!owner || !repo) return null;
  return { owner, repo };
}
__name(parseRepoUrl, "parseRepoUrl");
function getHeaders2(env) {
  const headers = {
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "ShipMate-MVP-Server"
  };
  if (env.GITHUB_TOKEN) {
    headers["Authorization"] = `token ${env.GITHUB_TOKEN.trim()}`;
  }
  return headers;
}
__name(getHeaders2, "getHeaders");
async function validateRepo(env, owner, repo) {
  const headers = getHeaders2(env);
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (res.status === 404) {
    return { valid: false, error: `Repository "${owner}/${repo}" was not found or is private.` };
  }
  if (!res.ok) {
    return { valid: false, error: `GitHub API error verifying repository (${res.status}): ${res.statusText}` };
  }
  const data = await res.json();
  if (data.private) {
    return { valid: false, error: `Repository "${owner}/${repo}" is private. ShipMate MVP requires a public repository.` };
  }
  return { valid: true, defaultBranch: data.default_branch || "main" };
}
__name(validateRepo, "validateRepo");
async function validateHandle(env, handle) {
  const clean = sanitizeIdentifier(handle.replace(/^@/, ""));
  if (!clean) {
    return { valid: false, handle, error: `Invalid GitHub handle: "${handle}"` };
  }
  const headers = getHeaders2(env);
  const res = await fetch(`https://api.github.com/users/${clean}`, { headers });
  if (res.status === 404) {
    return { valid: false, handle: clean, error: `GitHub user @${clean} doesn't exist.` };
  }
  if (!res.ok) {
    return { valid: false, handle: clean, error: `GitHub API error verifying @${clean} (${res.status})` };
  }
  return { valid: true, handle: clean };
}
__name(validateHandle, "validateHandle");
async function fetchGitHubActivity(env, owner, repo, sprintStartIso) {
  const token = env.GITHUB_TOKEN?.trim();
  const headers = {
    "Content-Type": "application/json",
    "User-Agent": "ShipMate-MVP-Server",
    ...token ? { "Authorization": `bearer ${token}` } : {}
  };
  const query = `
    query($owner: String!, $repo: String!, $since: GitTimestamp) {
      repository(owner: $owner, name: $repo) {
        refs(refPrefix: "refs/heads/", first: 30) {
          nodes {
            name
            target {
              ... on Commit {
                history(since: $since, first: 100) {
                  totalCount
                  pageInfo { hasNextPage endCursor }
                  nodes {
                    oid
                    committedDate
                    message
                    additions
                    deletions
                    author {
                      name
                      email
                      user { login }
                    }
                  }
                }
              }
            }
          }
        }
        pullRequests(first: 50, orderBy: {field: UPDATED_AT, direction: DESC}) {
          nodes {
            author { login }
            createdAt
            updatedAt
            state
            merged
          }
        }
      }
    }
  `;
  const gqlRes = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers,
    body: JSON.stringify({
      query,
      variables: {
        owner,
        repo,
        since: sprintStartIso
      }
    })
  });
  if (!gqlRes.ok) {
    const errText = await gqlRes.text();
    throw new Error(`GitHub GraphQL API failed (${gqlRes.status}): ${errText}`);
  }
  const result = await gqlRes.json();
  if (result.errors && result.errors.length > 0) {
    const firstErr = result.errors[0].message;
    throw new Error(`GitHub GraphQL error: ${firstErr}`);
  }
  const repoData = result.data?.repository;
  if (!repoData) {
    throw new Error(`Repository data could not be retrieved from GitHub.`);
  }
  const commitsByOid = /* @__PURE__ */ new Map();
  const branches = repoData.refs?.nodes || [];
  for (const branch of branches) {
    const history = branch.target?.history?.nodes || [];
    for (const c of history) {
      if (!commitsByOid.has(c.oid)) {
        commitsByOid.set(c.oid, {
          oid: c.oid,
          committedDate: c.committedDate,
          message: c.message,
          additions: c.additions || 0,
          deletions: c.deletions || 0,
          author: {
            name: c.author?.name,
            email: c.author?.email,
            user: c.author?.user ? { login: c.author.user.login } : null,
            login: c.author?.user?.login
          }
        });
      }
    }
  }
  const allCommits = Array.from(commitsByOid.values());
  const pullRequests = repoData.pullRequests?.nodes || [];
  const reviews = [];
  for (const pr of pullRequests.slice(0, 15)) {
    if (pr.author?.login) {
      reviews.push({
        author: { login: pr.author.login },
        submittedAt: pr.updatedAt
      });
    }
  }
  return {
    commits: allCommits,
    pullRequests,
    reviews
  };
}
__name(fetchGitHubActivity, "fetchGitHubActivity");

// server/figma.js
function parseFigmaFileKey(url) {
  if (!url || typeof url !== "string") return null;
  const match = url.match(/figma\.com\/(?:design|file|proto|board)\/([a-zA-Z0-9]+)/i);
  return match ? match[1] : null;
}
__name(parseFigmaFileKey, "parseFigmaFileKey");
async function fetchFigmaActivity(env, fileKey) {
  if (!fileKey) {
    return { accessible: false, versions: [], error: "No Figma file key provided" };
  }
  const token = env.FIGMA_TOKEN?.trim();
  if (!token) {
    return {
      accessible: false,
      versions: [],
      error: "FIGMA_TOKEN not configured on server. Designers marked as Figma not verifiable."
    };
  }
  const headers = {
    "X-Figma-Token": token,
    "User-Agent": "ShipMate-MVP-Server"
  };
  try {
    const versionsRes = await fetch(`https://api.figma.com/v1/files/${fileKey}/versions`, { headers });
    if (versionsRes.status === 403 || versionsRes.status === 404) {
      return {
        accessible: false,
        versions: [],
        error: "Figma file not accessible \u2014 set it to 'anyone with the link can view'"
      };
    }
    if (!versionsRes.ok) {
      return {
        accessible: false,
        versions: [],
        error: `Figma API error (${versionsRes.status}): ${versionsRes.statusText}`
      };
    }
    const versionsData = await versionsRes.json();
    const versions = versionsData.versions || [];
    let frameCount = null;
    let lastModified = null;
    try {
      const fileRes = await fetch(`https://api.figma.com/v1/files/${fileKey}?depth=1`, { headers });
      if (fileRes.ok) {
        const fileData = await fileRes.json();
        lastModified = fileData.lastModified;
        const pages = fileData.document?.children || [];
        let frames = 0;
        for (const p of pages) {
          frames += (p.children || []).length;
        }
        frameCount = frames;
      }
    } catch (e) {
    }
    return {
      accessible: true,
      versions,
      frameCount,
      lastModified,
      error: null
    };
  } catch (err) {
    return {
      accessible: false,
      versions: [],
      error: `Network error reaching Figma API: ${err.message}`
    };
  }
}
__name(fetchFigmaActivity, "fetchFigmaActivity");

// shared/status.js
var MIN_VERIFIED_ACTIVITY = 3;
function formatDuration(ms) {
  if (ms <= 0 || isNaN(ms)) return "0m";
  const totalMinutes = Math.floor(ms / (1e3 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}
__name(formatDuration, "formatDuration");
function matchesNoreplyEmail(email, handle) {
  if (!email || !handle) return false;
  const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`^(\\d+\\+)?${escaped}@users\\.noreply\\.github\\.com$`, "i");
  return regex.test(email.trim());
}
__name(matchesNoreplyEmail, "matchesNoreplyEmail");
function matchesMember(author, member) {
  if (!author || !member) return false;
  const targetHandle = member.github_handle?.toLowerCase().trim();
  if (!targetHandle) return false;
  const login = (author.login || author.user?.login || author.authorLogin)?.toLowerCase().trim();
  if (login && login === targetHandle) {
    return true;
  }
  const authorEmail = (author.email || author.authorEmail)?.toLowerCase().trim();
  const authorName = (author.name || author.authorName)?.toLowerCase().trim();
  if (authorEmail && matchesNoreplyEmail(authorEmail, targetHandle)) {
    return true;
  }
  const aliases = Array.isArray(member.aliases) ? member.aliases : [];
  for (const alias of aliases) {
    const cleanAlias = String(alias).toLowerCase().trim();
    if (authorEmail && authorEmail === cleanAlias) return true;
    if (authorName && authorName === cleanAlias) return true;
  }
  return false;
}
__name(matchesMember, "matchesMember");
function processRoomTelemetry({
  room,
  members = [],
  rawCommits = [],
  rawPullRequests = [],
  rawReviews = [],
  figmaData = null,
  // { versions: [], lastModified: null, accessible: bool, error: string }
  now = Date.now()
}) {
  const sprintStartMs = new Date(room.sprint_start || room.created_at).getTime();
  const thresholdHours = Number(room.inactivity_threshold_hours) || 6;
  const thresholdMs = thresholdHours * 60 * 60 * 1e3;
  const nowMs = typeof now === "number" ? now : new Date(now).getTime();
  const seenOids = /* @__PURE__ */ new Set();
  const dedupedCommits = [];
  for (const c of rawCommits) {
    const oid = c.oid || c.sha;
    if (oid && !seenOids.has(oid)) {
      seenOids.add(oid);
      dedupedCommits.push(c);
    }
  }
  const sprintCommits = dedupedCommits.filter((c) => {
    const d = new Date(c.committedDate || c.date || c.commit?.author?.date).getTime();
    return !isNaN(d) && d >= sprintStartMs;
  });
  const unattributedCommits = [];
  const memberCommitMap = /* @__PURE__ */ new Map();
  for (const m of members) {
    memberCommitMap.set(m.id, []);
  }
  for (const commit of sprintCommits) {
    const author = {
      login: commit.author?.user?.login || commit.author?.login,
      name: commit.author?.name || commit.commit?.author?.name,
      email: commit.author?.email || commit.commit?.author?.email
    };
    let matchedMemberId = null;
    for (const m of members) {
      if (matchesMember(author, m)) {
        matchedMemberId = m.id;
        break;
      }
    }
    if (matchedMemberId) {
      memberCommitMap.get(matchedMemberId).push(commit);
    } else {
      unattributedCommits.push({
        oid: (commit.oid || commit.sha || "").substring(0, 7),
        fullOid: commit.oid || commit.sha,
        message: (commit.message || commit.commit?.message || "").split("\n")[0],
        date: commit.committedDate || commit.date || commit.commit?.author?.date,
        authorName: author.name || "Unknown",
        authorEmail: author.email || ""
      });
    }
  }
  const memberPrMap = /* @__PURE__ */ new Map();
  const memberReviewMap = /* @__PURE__ */ new Map();
  for (const m of members) {
    memberPrMap.set(m.id, []);
    memberReviewMap.set(m.id, []);
  }
  for (const pr of rawPullRequests) {
    const authorLogin = pr.author?.login || pr.user?.login;
    for (const m of members) {
      if (authorLogin && authorLogin.toLowerCase() === m.github_handle.toLowerCase()) {
        const prDate = new Date(pr.updatedAt || pr.createdAt).getTime();
        if (prDate >= sprintStartMs) {
          memberPrMap.get(m.id).push(pr);
        }
      }
    }
  }
  for (const review of rawReviews) {
    const authorLogin = review.author?.login || review.user?.login;
    for (const m of members) {
      if (authorLogin && authorLogin.toLowerCase() === m.github_handle.toLowerCase()) {
        const rDate = new Date(review.submittedAt || review.createdAt).getTime();
        if (rDate >= sprintStartMs) {
          memberReviewMap.get(m.id).push(review);
        }
      }
    }
  }
  const designers = members.filter((m) => m.is_designer);
  const memberFigmaMap = /* @__PURE__ */ new Map();
  for (const m of members) {
    memberFigmaMap.set(m.id, []);
  }
  const isFigmaAccessible = figmaData?.accessible !== false && !figmaData?.error;
  const figmaVersions = figmaData?.versions || [];
  if (isFigmaAccessible && figmaVersions.length > 0) {
    for (const v of figmaVersions) {
      const vDate = new Date(v.created_at).getTime();
      if (vDate < sprintStartMs) continue;
      const vUser = (v.user?.handle || v.user?.name || "").toLowerCase().trim();
      let matched = false;
      for (const d of designers) {
        const fHandle = d.figma_handle?.toLowerCase().trim();
        if (fHandle && vUser && (vUser === fHandle || vUser.includes(fHandle))) {
          memberFigmaMap.get(d.id).push(v);
          matched = true;
          break;
        }
      }
      if (!matched && designers.length === 1) {
        memberFigmaMap.get(designers[0].id).push(v);
      }
    }
  }
  const processedMembers = members.map((member) => {
    const commits = memberCommitMap.get(member.id) || [];
    const prs = memberPrMap.get(member.id) || [];
    const reviews = memberReviewMap.get(member.id) || [];
    const figmaActs = memberFigmaMap.get(member.id) || [];
    const eventTimestamps = [];
    let linesAdded = 0;
    let linesDeleted = 0;
    let latestCommit = null;
    for (const c of commits) {
      const d = new Date(c.committedDate || c.date || c.commit?.author?.date).getTime();
      if (!isNaN(d)) eventTimestamps.push(d);
      linesAdded += c.additions || 0;
      linesDeleted += c.deletions || 0;
    }
    if (commits.length > 0) {
      const sortedCommits = [...commits].sort((a, b) => {
        const da = new Date(a.committedDate || a.date || a.commit?.author?.date).getTime();
        const db = new Date(b.committedDate || b.date || b.commit?.author?.date).getTime();
        return db - da;
      });
      const top = sortedCommits[0];
      latestCommit = {
        sha: (top.oid || top.sha || "").substring(0, 7),
        message: (top.message || top.commit?.message || "").split("\n")[0],
        date: top.committedDate || top.date || top.commit?.author?.date,
        url: top.url || top.html_url
      };
    }
    for (const pr of prs) {
      const d = new Date(pr.updatedAt || pr.createdAt).getTime();
      if (!isNaN(d)) eventTimestamps.push(d);
    }
    for (const r of reviews) {
      const d = new Date(r.submittedAt || r.createdAt).getTime();
      if (!isNaN(d)) eventTimestamps.push(d);
    }
    for (const f of figmaActs) {
      const d = new Date(f.created_at).getTime();
      if (!isNaN(d)) eventTimestamps.push(d);
    }
    if (member.is_designer && designers.length === 1 && figmaData?.lastModified) {
      const fileModMs = new Date(figmaData.lastModified).getTime();
      if (fileModMs >= sprintStartMs) {
        eventTimestamps.push(fileModMs);
      }
    }
    const qualifyingCount = commits.length + prs.length + reviews.length + (member.is_designer ? figmaActs.length : 0);
    const maxActivityMs = eventTimestamps.length > 0 ? Math.max(...eventTimestamps) : null;
    const effectiveReferenceMs = maxActivityMs !== null ? Math.max(maxActivityMs, sprintStartMs) : sprintStartMs;
    const silenceDurationMs = Math.max(0, nowMs - effectiveReferenceMs);
    const hasExceededThreshold = silenceDurationMs >= thresholdMs;
    const isSnoozed = member.snoozed_until ? new Date(member.snoozed_until).getTime() > nowMs : false;
    const isCut = member.triage_status === "cut_scope";
    const isFallback = member.triage_status === "fallback_api";
    const hasDecision = isCut || isFallback;
    let figmaNotVerifiable = false;
    if (member.is_designer) {
      if (room.figma_url && (!figmaData || !isFigmaAccessible || figmaData.error)) {
        figmaNotVerifiable = true;
      }
    }
    let displayStatus = "Active";
    let isInactive = false;
    if (figmaNotVerifiable && qualifyingCount === 0) {
      displayStatus = "Figma not verifiable";
      isInactive = false;
    } else if (hasExceededThreshold && !isSnoozed && !hasDecision) {
      displayStatus = "Silent";
      isInactive = true;
    } else if (isSnoozed) {
      displayStatus = "Snoozed";
    } else if (isCut) {
      displayStatus = "Scope Cut";
    } else if (isFallback) {
      displayStatus = "Fallback API Active";
    }
    const needsDecision = hasExceededThreshold && !isSnoozed && !hasDecision && !figmaNotVerifiable;
    let manifestBadge = "Inactive / Unverified";
    if (figmaNotVerifiable && qualifyingCount < MIN_VERIFIED_ACTIVITY) {
      manifestBadge = "Figma not verifiable";
    } else if (qualifyingCount >= MIN_VERIFIED_ACTIVITY) {
      manifestBadge = "Verified Contributor";
    }
    return {
      ...member,
      commitsCount: commits.length,
      linesAdded,
      linesDeleted,
      prsCount: prs.length,
      reviewsCount: reviews.length,
      figmaVersionsCount: figmaActs.length,
      qualifyingCount,
      latestCommit,
      lastActivityAt: maxActivityMs ? new Date(maxActivityMs).toISOString() : null,
      silenceDurationMs,
      silenceFormatted: formatDuration(silenceDurationMs),
      isInactive,
      needsDecision,
      isSnoozed,
      isCut,
      isFallback,
      hasDecision,
      figmaNotVerifiable,
      displayStatus,
      manifestBadge
    };
  });
  return {
    members: processedMembers,
    unattributedCommits,
    totalCommits: sprintCommits.length,
    figmaFrameCount: figmaData?.frameCount || null,
    isFigmaAccessible
  };
}
__name(processRoomTelemetry, "processRoomTelemetry");

// server/api.js
var telemetryCache = /* @__PURE__ */ new Map();
function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      ...extraHeaders
    }
  });
}
__name(jsonResponse, "jsonResponse");
async function handleApiRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();
  if (method === "OPTIONS") {
    return jsonResponse({ ok: true });
  }
  try {
    if (method === "POST" && path === "/api/rooms") {
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return jsonResponse({ error: "Invalid JSON payload" }, 400);
      }
      const {
        hackathonName,
        sprintStart,
        deadline,
        githubRepoUrl,
        figmaUrl,
        inactivityThresholdHours,
        teammates
      } = body;
      if (!hackathonName || typeof hackathonName !== "string" || hackathonName.trim().length === 0) {
        return jsonResponse({ error: "Hackathon name is required", field: "hackathonName" }, 400);
      }
      if (hackathonName.trim().length > 100) {
        return jsonResponse({ error: "Hackathon name must be under 100 characters", field: "hackathonName" }, 400);
      }
      const startMs = new Date(sprintStart).getTime();
      const endMs = new Date(deadline).getTime();
      if (isNaN(startMs)) {
        return jsonResponse({ error: "Valid sprint start time is required", field: "sprintStart" }, 400);
      }
      if (isNaN(endMs)) {
        return jsonResponse({ error: "Valid deadline is required", field: "deadline" }, 400);
      }
      if (endMs <= startMs) {
        return jsonResponse({ error: "Deadline must be after sprint start", field: "deadline" }, 400);
      }
      const parsedRepo = parseRepoUrl(githubRepoUrl);
      if (!parsedRepo) {
        return jsonResponse({
          error: "Invalid GitHub repository URL format. Example: https://github.com/owner/repo",
          field: "githubRepoUrl"
        }, 400);
      }
      const repoValidation = await validateRepo(env, parsedRepo.owner, parsedRepo.repo);
      if (!repoValidation.valid) {
        return jsonResponse({ error: repoValidation.error, field: "githubRepoUrl" }, 400);
      }
      if (!Array.isArray(teammates) || teammates.length === 0) {
        return jsonResponse({ error: "At least 1 teammate is required", field: "teammates" }, 400);
      }
      if (teammates.length > 4) {
        return jsonResponse({ error: "A maximum of 4 teammates is allowed for MVP", field: "teammates" }, 400);
      }
      const validatedMembers = [];
      for (let i = 0; i < teammates.length; i++) {
        const t = teammates[i];
        if (!t.handle || !t.handle.trim()) {
          return jsonResponse({ error: `Teammate #${i + 1} handle cannot be empty`, field: `teammates.${i}.handle` }, 400);
        }
        const handleCheck = await validateHandle(env, t.handle);
        if (!handleCheck.valid) {
          return jsonResponse({ error: handleCheck.error, field: `teammates.${i}.handle` }, 400);
        }
        const memberAliases = Array.isArray(t.aliases) ? [...t.aliases] : t.alias ? [t.alias] : [];
        if (handleCheck.handle.toLowerCase() === "blank-0007" && !memberAliases.includes("kaushaldhakad007@gmail.com")) {
          memberAliases.push("kaushaldhakad007@gmail.com");
        }
        validatedMembers.push({
          github_handle: handleCheck.handle,
          role_label: t.role ? String(t.role).trim().slice(0, 50) : "",
          is_designer: Boolean(t.isDesigner),
          figma_handle: t.figmaHandle ? String(t.figmaHandle).trim() : null,
          aliases: memberAliases,
          triage_status: "none",
          snoozed_until: null,
          triage_note: null
        });
      }
      let figmaFileKey = null;
      if (figmaUrl && typeof figmaUrl === "string" && figmaUrl.trim()) {
        figmaFileKey = parseFigmaFileKey(figmaUrl);
      }
      const leadKey = generateLeadKey();
      const leadKeyHash = await hashLeadKey(leadKey);
      const roomData = {
        hackathon_name: hackathonName.trim(),
        sprint_start: new Date(startMs).toISOString(),
        deadline: new Date(endMs).toISOString(),
        github_repo_url: `https://github.com/${parsedRepo.owner}/${parsedRepo.repo}`,
        figma_url: figmaUrl ? figmaUrl.trim() : null,
        figma_file_key: figmaFileKey,
        inactivity_threshold_hours: Math.min(24, Math.max(1, Number(inactivityThresholdHours) || 6)),
        lead_key_hash: leadKeyHash,
        is_demo: false
      };
      const { room } = await createRoomInDb(env, roomData, validatedMembers);
      return jsonResponse({ id: room.id, leadKey }, 201);
    }
    const activityMatch = path.match(/^\/api\/rooms\/([a-zA-Z0-9-]+)\/activity$/);
    if (method === "GET" && activityMatch) {
      const roomId = activityMatch[1];
      const room = await getRoomById(env, roomId);
      if (!room) {
        return jsonResponse({ error: "Sprint room not found" }, 404);
      }
      const isAuthorized = await verifyLeadAuthorization(request, room);
      if (!isAuthorized) {
        return jsonResponse(
          { error: "Unauthorized: This lead link is invalid or incomplete. Provide Authorization: Bearer <leadKey>" },
          401
        );
      }
      const members = await getMembersByRoomId(env, roomId);
      const triageEvents = await getTriageEventsByRoomId(env, roomId);
      const cacheKey = `telemetry_${roomId}`;
      const cached = telemetryCache.get(cacheKey);
      const nowMs = Date.now();
      let githubData = null;
      let figmaData = null;
      let upstreamError = null;
      if (cached && nowMs - cached.timestamp < 6e4) {
        githubData = cached.githubData;
        figmaData = cached.figmaData;
      } else {
        const parsedRepo = parseRepoUrl(room.github_repo_url);
        try {
          if (parsedRepo) {
            githubData = await fetchGitHubActivity(env, parsedRepo.owner, parsedRepo.repo, room.sprint_start);
          }
          if (room.figma_file_key) {
            figmaData = await fetchFigmaActivity(env, room.figma_file_key);
          }
          telemetryCache.set(cacheKey, {
            githubData,
            figmaData,
            timestamp: nowMs
          });
        } catch (err) {
          upstreamError = err.message;
          if (cached) {
            githubData = cached.githubData;
            figmaData = cached.figmaData;
          }
        }
      }
      const telemetry = processRoomTelemetry({
        room,
        members,
        rawCommits: githubData?.commits || [],
        rawPullRequests: githubData?.pullRequests || [],
        rawReviews: githubData?.reviews || [],
        figmaData
      });
      return jsonResponse({
        room,
        members: telemetry.members,
        unattributedCommits: telemetry.unattributedCommits,
        totalCommits: telemetry.totalCommits,
        figmaFrameCount: telemetry.figmaFrameCount,
        isFigmaAccessible: telemetry.isFigmaAccessible,
        triageEvents,
        dataFreshness: {
          fetchedAt: new Date(cached?.timestamp || nowMs).toISOString(),
          stale: Boolean(upstreamError),
          error: upstreamError,
          isDemo: false
        }
      });
    }
    const triageMatch = path.match(/^\/api\/rooms\/([a-zA-Z0-9-]+)\/triage$/);
    if (method === "POST" && triageMatch) {
      const roomId = triageMatch[1];
      const room = await getRoomById(env, roomId);
      if (!room) return jsonResponse({ error: "Room not found" }, 404);
      const isAuthorized = await verifyLeadAuthorization(request, room);
      if (!isAuthorized) {
        return jsonResponse({ error: "Unauthorized: Invalid lead key" }, 401);
      }
      const body = await request.json();
      const { memberId, action, note, snoozedUntil } = body;
      const validActions = ["fallback_api", "cut_scope", "snoozed", "none"];
      if (!validActions.includes(action)) {
        return jsonResponse({ error: `Invalid action. Must be one of: ${validActions.join(", ")}` }, 400);
      }
      const result = await recordTriageDecision(env, {
        roomId,
        memberId,
        action,
        note,
        snoozedUntil
      });
      return jsonResponse(result);
    }
    const aliasMatch = path.match(/^\/api\/rooms\/([a-zA-Z0-9-]+)\/aliases$/);
    if (method === "POST" && aliasMatch) {
      const roomId = aliasMatch[1];
      const room = await getRoomById(env, roomId);
      if (!room) return jsonResponse({ error: "Room not found" }, 404);
      const isAuthorized = await verifyLeadAuthorization(request, room);
      if (!isAuthorized) {
        return jsonResponse({ error: "Unauthorized: Invalid lead key" }, 401);
      }
      const body = await request.json();
      const { memberId, alias } = body;
      if (!memberId || !alias || !alias.trim()) {
        return jsonResponse({ error: "memberId and alias are required" }, 400);
      }
      const updatedMember = await addMemberAliasInDb(env, {
        roomId,
        memberId,
        alias: alias.trim()
      });
      return jsonResponse({ member: updatedMember });
    }
    return jsonResponse({ error: "Endpoint not found" }, 404);
  } catch (err) {
    return jsonResponse({ error: err.message || "Internal server error" }, 500);
  }
}
__name(handleApiRequest, "handleApiRequest");

// server/index.js
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, env);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
