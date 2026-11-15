#!/usr/bin/env bash
# ==============================================================================
# JLauncherOS & JARVIS Knowledge Base Syncer (gdrive / gdocs / NotebookLM)
# ==============================================================================
set -euo pipefail

export PATH="$HOME/.gemini/antigravity/bin:$PATH"

echo "============================================================"
echo "🤖 JLAUNCHEROS KNOWLEDGE BASE SYNCER (Google Drive / NotebookLM)"
echo "============================================================"

# Check CLI availability
if ! command -v gdrive &>/dev/null; then
    echo "❌ Errore: 'gdrive' CLI non trovato nel PATH ($PATH)."
    echo "Assicurati di aver installato il plugin gdrive."
    exit 1
fi

# Check Authentication Status
echo "🔍 Verifica credenziali OAuth2..."
GDRIVE_STATUS=$(gdrive auth status 2>&1 || true)
echo "Stato gdrive: $GDRIVE_STATUS"

if echo "$GDRIVE_STATUS" | grep -qi "Not logged in"; then
    echo ""
    echo "⚠️  ATTENZIONE: gdrive non risulta autenticato."
    echo "Per effettuare l'accesso una-tantum, esegui nel terminale:"
    echo "   gdrive auth login"
    echo "e segui il link autorizzativo nel browser."
    echo ""
    exit 2
fi

echo "✅ Autenticazione gdrive verificata."

FOLDER_NAME="JLauncherOS_Knowledge_Base_Sources"
echo "📁 Ricerca cartella remota '$FOLDER_NAME'..."

FOLDER_SEARCH=$(gdrive readonly search --name-contains "$FOLDER_NAME" --type folder --json 2>/dev/null || true)
FOLDER_ID=""

if [ -n "$FOLDER_SEARCH" ] && [ "$FOLDER_SEARCH" != "[]" ]; then
    FOLDER_ID=$(echo "$FOLDER_SEARCH" | grep -o '"id": "[^"]*' | head -n 1 | cut -d'"' -f4 || true)
fi

if [ -z "$FOLDER_ID" ]; then
    echo "📂 Cartella '$FOLDER_NAME' non trovata su Drive. Creazione in corso..."
    MKDIR_OUT=$(gdrive mutate mkdir "$FOLDER_NAME" --json 2>&1)
    FOLDER_ID=$(echo "$MKDIR_OUT" | grep -o '"id": "[^"]*' | head -n 1 | cut -d'"' -f4 || true)
fi

echo "📁 Cartella remota target ID: $FOLDER_ID"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "📍 Repository root: $REPO_ROOT"

DOCS_TO_SYNC=()

# Architettura e Roadmap principali
for f in "$REPO_ROOT/docs"/0*.md "$REPO_ROOT/docs/MASTER_ARCHITECTURE_TREEMAP.md"; do
    [ -f "$f" ] && DOCS_TO_SYNC+=("$f")
done

# Fonti di rilascio incrementale
if [ -d "$REPO_ROOT/docs/sources" ]; then
    for f in "$REPO_ROOT/docs/sources"/*.md; do
        [ -f "$f" ] && DOCS_TO_SYNC+=("$f")
    done
fi

echo "📄 Documenti identificati per la sincronizzazione: ${#DOCS_TO_SYNC[@]}"

for doc_path in "${DOCS_TO_SYNC[@]}"; do
    doc_name="$(basename "$doc_path")"
    echo "  -> Sincronizzazione: $doc_name..."
    
    EXISTING_FILE=$(gdrive readonly search --parent-id "$FOLDER_ID" --name-contains "$doc_name" --json 2>/dev/null || true)
    FILE_ID=""
    if [ -n "$EXISTING_FILE" ] && [ "$EXISTING_FILE" != "[]" ]; then
        FILE_ID=$(echo "$EXISTING_FILE" | grep -o '"id": "[^"]*' | head -n 1 | cut -d'"' -f4 || true)
    fi

    if [ -n "$FILE_ID" ]; then
        echo "     Aggiornamento file esistente (ID: $FILE_ID)..."
        gdrive mutate update "$FILE_ID" "$doc_path" >/dev/null
    else
        echo "     Nuovo caricamento come Google Doc nativo..."
        gdrive mutate upload "$doc_path" --parent "$FOLDER_ID" --mime-type "application/vnd.google-apps.document" >/dev/null
    fi
done

echo ""
echo "============================================================"
echo "🎉 SINCRONIZZAZIONE COMPLETATA CON SUCCESSO!"
echo "ID Cartella Google Drive: $FOLDER_ID"
echo "URL Cartella: https://drive.google.com/drive/folders/$FOLDER_ID"
echo "I file sono pronti per essere utilizzati come fonti in NotebookLM / Gemini."
echo "============================================================"
