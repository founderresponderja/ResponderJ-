// Responder Já — pedidos ao servidor, usados pela janela (popup.js) e pelo background.js.
// A chave fica só neste navegador (chrome.storage.local) e só é enviada para www.responderja.pt.

const API = "https://www.responderja.pt/api/extension";

async function getKey() {
  return (await chrome.storage.local.get("extensionKey")).extensionKey || null;
}

/** key: chave a experimentar antes de a guardar; sem ela, usa a que está guardada. */
async function api(path, { key, ...init } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key || (await getKey())}`,
        // A versão instalada: se lhe faltar uma correção de segurança, a Sofia avisa na app.
        "X-RJ-App": `extension/${chrome.runtime.getManifest().version}` },
    });
  } catch {
    throw new Error("Sem ligação ao Responder Já. Verifique a internet e tente outra vez.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `O servidor não respondeu bem (erro ${res.status}). Tente outra vez daqui a pouco.`);
    err.status = res.status;
    throw err;
  }
  return data;
}
