#!/bin/sh
# Reads the live records with the read-only key (b253); it can never change them.
#   server/read-live.sh state [season id]   a season as Universal sees it
#   server/read-live.sh export              every table, the settings, the people
#   server/read-live.sh buildnotes          the App Developers' Build Notes (b492)
#   server/read-live.sh buildnotes-take     the same, and moves every To Build note to Being Built (b533, practice)
#   server/read-live.sh file n_xxxxxxxx     a screenshot named in a Build Note (b492)
#   server/read-live.sh buildnotes-both     buildnotes-take on live AND on practice, one after the other (b559, Gita 23 Dec:
#                                           "When I say to build build notes, it should take from and build both")
#   server/read-live.sh lastyear <season id> <list.json>   replaces last year's Big Books per event with the
#                                           list in the file, [{"region","event","sold"}] (b605; never commit that file).
#                                           Live, unless TBS_URL names practice
#   server/read-live.sh past <tour.json>    a whole tour from before the app, from its sheets (b727; never commit that file).
#                                           Practice only for now: set TBS_URL to practice. Sent again, only what differs changes
# Needs TBS_READ_KEY (set in the Claude cloud environment). See server/README.md.
set -e
URL="${TBS_URL:-https://tbs-server.gitagovinda.workers.dev/}"
[ -n "$TBS_READ_KEY" ] || { echo "TBS_READ_KEY is not set (see server/README.md, The read-only key)." >&2; exit 1; }
WHAT="${1:-state}"
if [ "$WHAT" = buildnotes-both ]; then
  echo "== live =="; TBS_URL=https://tbs-server.gitagovinda.workers.dev/ sh "$0" buildnotes-take; echo
  echo "== practice =="; TBS_URL=https://tbs-practice.gitagovinda.workers.dev/ sh "$0" buildnotes-take; echo
  exit 0
fi
if [ "$WHAT" = lastyear ]; then
  BODY="{\"action\":\"readOnly\",\"what\":\"lastyear-list\",\"season\":\"$2\",\"list\":$(cat "$3")}"
elif [ "$WHAT" = past ]; then
  F=$(mktemp); trap 'rm -f "$F"' EXIT
  { printf '{"action":"readOnly","what":"past-tour","tour":'; cat "$2"; printf '}'; } > "$F"; BODY="@$F"
elif [ "$WHAT" = file ]; then BODY="{\"action\":\"readOnly\",\"what\":\"file\",\"id\":\"$2\"}"
elif [ -n "$2" ]; then BODY="{\"action\":\"readOnly\",\"what\":\"$WHAT\",\"season\":\"$2\"}"
else BODY="{\"action\":\"readOnly\",\"what\":\"$WHAT\"}"; fi
curl -sS --fail-with-body -X POST "$URL" -H "Authorization: Bearer $TBS_READ_KEY" -H 'Content-Type: application/json' -d "$BODY"
