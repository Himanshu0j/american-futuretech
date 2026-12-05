#!/usr/bin/env bash
# Trigger a Hostinger Node.js redeploy for americanfuturetechllc.com.
#
# Setup (one time):
#   1. hPanel -> Account -> API -> create token (no expiry needed).
#   2. Save it, alone on one line, to:  deploy/hostinger-token.local
#      (git-ignored; never commit it).
#
# Usage:
#   bash deploy/trigger-redeploy.sh --check    # validate token, show account/website, no changes
#   bash deploy/trigger-redeploy.sh            # start the build and poll until done
#
# Options: --domain <domain>  --branch <branch>  --node <path-to-node>
set -uo pipefail

DOMAIN="americanfuturetechllc.com"
BRANCH="main"
API="https://developers.hostinger.com"
MODE="deploy"
NODE_BIN="${NODE_BIN:-node}"

while [ $# -gt 0 ]; do
  case "$1" in
    --check) MODE="check"; shift ;;
    --domain) DOMAIN="$2"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    --node) NODE_BIN="$2"; shift 2 ;;
    -h|--help) sed -n '1,20p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

# --- locate token file -------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOKEN_FILE=""
for candidate in \
  "$SCRIPT_DIR/hostinger-token.local" \
  "$SCRIPT_DIR/../.work-fix/deploy/hostinger-token.local" \
  "$SCRIPT_DIR/.hostinger-token" ; do
  if [ -s "$candidate" ]; then TOKEN_FILE="$candidate"; break; fi
done

if [ -z "$TOKEN_FILE" ]; then
  cat >&2 <<EOF
No API token found.

Create a Hostinger API token: hPanel -> Account -> API -> Create token
Then save it on a single line in:  $SCRIPT_DIR/hostinger-token.local
(that path is git-ignored)

Re-run:  bash deploy/trigger-redeploy.sh --check
EOF
  exit 1
fi

TOKEN="$(tr -d '\r\n' < "$TOKEN_FILE" | tr -d ' ')"
if [ "${#TOKEN}" -lt 20 ]; then
  echo "Token file $TOKEN_FILE looks too short to be a Hostinger token." >&2
  exit 1
fi

AUTH="Authorization: Bearer $TOKEN"

# --- helpers -----------------------------------------------------------------
jget() { # jget <json> <js-expression using j>
  "$NODE_BIN" -e '
    let raw = "";
    process.stdin.on("data", (c) => (raw += c)).on("end", () => {
      let j;
      try { j = JSON.parse(raw); } catch (e) { console.error("BAD_JSON"); process.exit(3); }
      try {
        const v = Function("j", "return (" + process.argv[1] + ")")(j);
        process.stdout.write(v === undefined || v === null ? "" : String(v));
      } catch (e) { process.exit(4); }
    });
  ' "$1"
}

api() { # api <METHOD> <path> [json-body]
  local method="$1" path="$2" body="${3:-}"
  local out status
  local tmp; tmp="$(mktemp)"
  if [ -n "$body" ]; then
    status="$(curl -sS -o "$tmp" -w '%{http_code}' -X "$method" "$API$path" \
      -H "$AUTH" -H 'Content-Type: application/json' -H 'Accept: application/json' \
      --data-binary "$body" --max-time 90)"
  else
    status="$(curl -sS -o "$tmp" -w '%{http_code}' -X "$method" "$API$path" \
      -H "$AUTH" -H 'Accept: application/json' --max-time 60)"
  fi
  out="$(cat "$tmp")"; rm -f "$tmp"
  LAST_STATUS="$status"
  LAST_BODY="$out"
  if [ "$status" -ge 400 ]; then
    echo "HTTP $status on $method $path" >&2
    echo "$out" >&2
    return 1
  fi
  return 0
}

# --- 1. account + website ----------------------------------------------------
if ! api GET "/api/hosting/v1/websites?domain_filter=$DOMAIN&per_page=100"; then
  echo "Token rejected or website lookup failed." >&2
  exit 1
fi
USERNAME="$(
  printf '%s' "$LAST_BODY" | "$NODE_BIN" -e '
    let r="";process.stdin.on("data",c=>r+=c).on("end",()=>{
      try{const j=JSON.parse(r);const list=j.data||[];
        const hit=list.find(w=>(w.domain||"").toLowerCase()===process.argv[1].toLowerCase())||list[0];
        if(!hit){process.exit(5);}
        process.stdout.write(String(hit.username||""));
      }catch(e){process.exit(5);}
    });' "$DOMAIN"
)" || { echo "Could not find $DOMAIN in this account." >&2; echo "$LAST_BODY" >&2; exit 1; }

if [ -z "$USERNAME" ]; then
  echo "Could not determine the hosting account username for $DOMAIN." >&2
  echo "$LAST_BODY" >&2
  exit 1
fi

echo "Account: $USERNAME | Website: $DOMAIN"

# --- 2. stored build settings ------------------------------------------------
SETTINGS_PATH="/api/hosting/v1/accounts/$USERNAME/websites/$DOMAIN/nodejs/builds/settings"
if ! api GET "$SETTINGS_PATH"; then
  echo "Could not read Node.js build settings (is this a Node.js website?)." >&2
  exit 1
fi
SETTINGS="$LAST_BODY"
echo "Stored build settings: $(printf '%s' "$SETTINGS" | head -c 600)"

if [ "$MODE" = "check" ]; then
  echo "Check passed. Run without --check to start the build."
  exit 0
fi

# --- 3. git source -----------------------------------------------------------
if ! api GET "/api/hosting/v1/git/installations"; then
  echo "Could not list Git installations." >&2
  exit 1
fi
INSTALLS="$LAST_BODY"
INSTALL_UUID="$(printf '%s' "$INSTALLS" | "$NODE_BIN" -e '
  let r="";process.stdin.on("data",c=>r+=c).on("end",()=>{
    try{const j=JSON.parse(r);const list=Array.isArray(j)?j:(j.data||[]);
      const a=list.find(x=>x&&x.status==="active")||list[0];
      process.stdout.write(a&&a.uuid?String(a.uuid):"");}catch(e){}
  });')"
if [ -z "$INSTALL_UUID" ]; then
  echo "No Git installation found. Connect GitHub once in hPanel (Website -> Advanced -> Git)." >&2
  echo "$INSTALLS" >&2
  exit 1
fi

REMOTE="$(git -C "$SCRIPT_DIR/.." remote get-url origin 2>/dev/null || true)"
OWNER="$(printf '%s' "$REMOTE" | sed -E 's#.*github\.com[:/]##; s#/.*##')"
REPO="$(printf '%s' "$REMOTE" | sed -E 's#.*github\.com[:/][^/]+/##; s#\.git$##')"
if [ -z "$OWNER" ] || [ -z "$REPO" ]; then
  OWNER="Himanshu0j"; REPO="american-futuretech"
fi
echo "Git source: $OWNER/$REPO@$BRANCH (installation $INSTALL_UUID)"

# --- 4. compose request from stored settings --------------------------------
BODY="$(
  printf '%s' "$SETTINGS" | "$NODE_BIN" -e '
    let r="";process.stdin.on("data",c=>r+=c).on("end",()=>{
      let s={};try{s=JSON.parse(r);}catch(e){console.error("BAD_SETTINGS_JSON");process.exit(3);}
      const pick=(...keys)=>{for(const k of keys) if(s[k]!==undefined && s[k]!==null) return s[k];return undefined;};
      const body={
        node_version: pick("node_version","nodeVersion") ?? 20,
        app_type: pick("app_type","appType") ?? "other",
        root_directory: pick("root_directory","rootDirectory") ?? "",
        output_directory: pick("output_directory","outputDirectory") ?? "",
        build_script: pick("build_script","buildScript") ?? "build",
        source_type: "git",
        source_options: {
          owner: process.argv[1],
          repository: process.argv[2],
          branch: process.argv[3],
          installation_uuid: process.argv[4]
        }
      };
      const entry=pick("entry_file","entryFile"); if(entry) body.entry_file=entry;
      const pm=pick("package_manager","packageManager"); if(pm) body.package_manager=pm;
      const rt=pick("runtime"); if(rt) body.runtime=rt;
      process.stdout.write(JSON.stringify(body));
    });' "$OWNER" "$REPO" "$BRANCH" "$INSTALL_UUID"
)"
if [ -z "$BODY" ]; then echo "Could not compose the build request." >&2; exit 1; fi
echo "Request body: $BODY"

# --- 5. start the build ------------------------------------------------------
BUILDS_PATH="/api/hosting/v1/accounts/$USERNAME/websites/$DOMAIN/nodejs/builds"
if ! api POST "$BUILDS_PATH" "$BODY"; then
  echo "Build was not started." >&2
  exit 1
fi
BUILD_UUID="$(printf '%s' "$LAST_BODY" | "$NODE_BIN" -e '
  let r="";process.stdin.on("data",c=>r+=c).on("end",()=>{
    try{const j=JSON.parse(r);const v=j.uuid||(j.data&&j.data.uuid)||"";process.stdout.write(String(v));}catch(e){}
  });')"
echo "Build started: ${BUILD_UUID:-see response}"
echo "$LAST_BODY" | head -c 1200; echo

# --- 6. poll ----------------------------------------------------------------
if [ -n "$BUILD_UUID" ]; then
  for i in $(seq 1 60); do
    sleep 15
    if api GET "$BUILDS_PATH?per_page=5"; then
      STATE="$(printf '%s' "$LAST_BODY" | "$NODE_BIN" -e '
        let r="";process.stdin.on("data",c=>r+=c).on("end",()=>{
          try{const j=JSON.parse(r);const b=((j.data)||[]).find(x=>x.uuid===process.argv[1]);
            process.stdout.write(b?(b.state||""):"");}catch(e){}
        });' "$BUILD_UUID")"
      echo "[$((i*15))s] build state: ${STATE:-unknown}"
      case "$STATE" in
        completed) echo "Build completed."; break ;;
        failed) echo "Build FAILED - fetch logs:" >&2
                echo "GET $API$BUILDS_PATH/$BUILD_UUID/logs" >&2; break ;;
      esac
    fi
  done
fi

echo "Live commit:"
curl -sS --max-time 30 "https://$DOMAIN/api/health" | head -c 400; echo
