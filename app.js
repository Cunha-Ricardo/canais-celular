// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
// Projeto Canais · Vinicius Freitas · github.com/VincFreitas/projeto-canais
// App do celular: fala só com o repositório PRIVADO de fila, pela API do GitHub, com a chave do dono guardada neste
// aparelho. Vídeo novo vai num ramo entrada/<canal>-<id> e o workflow "celular" da nuvem confere e põe na fila
// (darkops/celular.py). Todo texto que vem da fila entra na tela por textContent, nunca como HTML.
"use strict";

const API = "https://api.github.com";
const FUSOS = {"pt-BR": "America/Sao_Paulo", "pt-PT": "Europe/Lisbon", "en-US": "America/New_York",
  "en-GB": "Europe/London", "es-MX": "America/Mexico_City", "es-US": "America/New_York", "es-ES": "Europe/Madrid",
  "fr-FR": "Europe/Paris", "de-DE": "Europe/Berlin", "it-IT": "Europe/Rome"};
const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const PRESETS = {"1 por dia": ["19:00"], "2 por dia": ["12:00", "19:00"], "3 por dia": ["09:00", "13:00", "19:00"],
  "4 por dia": ["09:00", "12:00", "16:00", "20:00"]};
const TAMANHO_MAX = 95 * 1024 * 1024; // a API do GitHub aceita arquivos de até 100 MB

const estado = {chave: localStorage.getItem("canais-chave") || "", repo: localStorage.getItem("canais-repo") || "",
  canal: localStorage.getItem("canais-canal") || "", ramo: "main", perfil: null, fila: [], aba: "fila",
  numeros: null, ordemNumeros: "recentes", filtroComentarios: "sem-resposta", pedidos: {}, respostas: {},
  respondendo: null, capas: {}};
// respostas de um toque (o perfil pode trazer as dele em "respostas_prontas"); o dono edita antes de publicar
const RESPOSTAS_PRONTAS = ["Valeu demais! ❤", "Boa pergunta! Pode virar vídeo 👀", "Obrigado por assistir! Tem vídeo novo todo dia 🙌",
  "Kkkk verdade 😅"];
const JANELA_SLOT_H = 6;   // agenda.JANELA_SLOT_H: um post até 6 h depois do horário ainda vale para ele
const LONGO_S = 35;        // acima disso o Short do canal trava (em 2026-12 a pessoa assistia uns 18 s em média)

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "classe") n.className = v; else if (k === "texto") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const f of filhos) if (f) n.append(f);
  return n;
}
// ícones de traço (o mesmo conjunto das abas), montados pelo DOM: nada de HTML vindo de texto
const ICONES = {
  cima: ["M12 19V5", "M5 12l7-7 7 7"], baixo: ["M12 5v14", "M19 12l-7 7-7-7"], primeiro: ["M5 4h14", "M18 14l-6-6-6 6", "M12 8v12"],
  lapis: ["M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5z", "M15 5l4 4"],
  certo: ["M20 6 9 17l-5-5"], x: ["M18 6 6 18", "M6 6l12 12"], direita: ["m9 18 6-6-6-6"], esquerda: ["m15 18-6-6 6-6"],
  carlos: ["M7 8.6v2.2a5 5 0 0 0 10 0V8.6", "M7 8.6C7 5.4 9 3.4 12 3.4s5 2 5 5.2c-2.6 0-4.6-.7-6-2.2C10.2 7.7 8.8 8.5 7 8.6z",
    "M9.3 13.2c.9-1 1.8-1 2.7-.2.9-.8 1.8-.8 2.7.2", "M3.5 21c.3-2.7 1.9-4.2 4.7-4.8L12 20l3.8-3.8c2.8.6 4.4 2.1 4.7 4.8", "M12 20v1"], fora: ["M7 7h10v10", "M7 17 17 7"],
  tendencia: ["M3 17l6-6 4 4 8-8", "M14 7h7v7"], queda: ["M3 7l6 6 4-4 8 8", "M14 17h7v-7"], grafico:["M3 3v18h18", "M18 17V9", "M13 17V5", "M8 17v-3"],
  texto: ["M4 6h12", "M4 11h12", "M4 16h6", "m13.5 17 2.5 2.5 5-5"],
  alvo: ["M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18", "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8", "M12 12h.01"],
  enviar: ["M22 2 11 13", "m22 2-7 20-4-9-9-4z"],
  nuvem: ["M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"],
  pc: ["M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M8 21h8", "M12 17v4"],
  olho: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  coracao: ["M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"],
  balao: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"], relogio: ["M12 7v5l3 2", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"],
  relatorio: ["M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1z", "M8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2", "M9 11h6", "M9 15h4"],
  filme: ["M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z", "M10 9.5v5l4-2.5z"],
  maleta: ["M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z", "M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2", "M3 13h18"],
};
function icone(nome) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "ic"); svg.setAttribute("aria-hidden", "true");
  for (const d of ICONES[nome] || []) { const p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.append(p); }
  return svg;
}
// título de uma frase só fica sem o ponto final (o PC escreve as frases com ponto)
const semPonto = (t) => { const s = String(t || "").trim(); return /\.\s/.test(s) ? s : s.replace(/\.$/, ""); };
// "hoje 19:00" vira ["hoje", "19:00"]: o horário vai em fonte mono
const separarHora = (t) => { const i = t.lastIndexOf(" "); return [t.slice(0, i), t.slice(i + 1)]; };

function aviso(texto, erro = false) {
  const a = $("aviso");
  a.textContent = texto; a.hidden = !texto; a.classList.toggle("erro", erro);
  if (texto && !erro) setTimeout(() => { if (a.textContent === texto) a.hidden = true; }, 4000);
}

// ---------- GitHub ----------
async function gh(metodo, caminho, corpo) {
  let url = caminho.startsWith("http") ? caminho : API + caminho;
  // sem `cache: "no-store"`: o Safari do iPhone manda Cache-Control junto e o GitHub recusa o pedido (CORS);
  // o número no fim do endereço evita a resposta guardada de até 60 s
  if (metodo === "GET") url += (url.includes("?") ? "&" : "?") + "_=" + Date.now();
  let r;
  try {
    r = await fetch(url, {
    method: metodo,
    headers: {"Authorization": "Bearer " + estado.chave, "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", ...(corpo ? {"Content-Type": "application/json"} : {})},
    body: corpo ? JSON.stringify(corpo) : undefined});
  } catch (e) {
    throw new Error(`sem resposta do GitHub (${e.message}). Confira a internet e tente de novo`);
  }
  if (r.status === 404) return null;
  if (!r.ok) {
    const t = await r.text();
    const e = new Error(r.status === 401 ? "a chave não vale mais (crie outra e entre de novo)" :
      r.status === 403 ? "a chave não tem permissão para isso" : `GitHub respondeu ${r.status}: ${t.slice(0, 160)}`);
    e.status = r.status; throw e;
  }
  return r.status === 204 ? {} : r.json();
}
function deBase64(b64) {
  const bin = atob(b64.replace(/\n/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
async function lerJson(caminho) {
  const d = await gh("GET", `/repos/${estado.repo}/contents/${caminho}?ref=${estado.ramo}`);
  if (!d || Array.isArray(d)) return null;
  try { return JSON.parse(deBase64(d.content)); } catch { return null; }
}
async function listar(caminho) {
  const d = await gh("GET", `/repos/${estado.repo}/contents/${caminho}?ref=${estado.ramo}`);
  return Array.isArray(d) ? d : [];
}
// vários arquivos num commit só (texto em `conteudo` ou blob já enviado em `sha`); tenta de novo se a nuvem gravou junto
async function montarCommit(arquivos, mensagem) {
  const ref = await gh("GET", `/repos/${estado.repo}/git/ref/heads/${estado.ramo}`);
  const pai = await gh("GET", `/repos/${estado.repo}/git/commits/${ref.object.sha}`);
  const arvore = await gh("POST", `/repos/${estado.repo}/git/trees`, {base_tree: pai.tree.sha,
    tree: arquivos.map((a) => ({path: a.caminho, mode: "100644", type: "blob",
      ...(a.sha ? {sha: a.sha} : {content: a.conteudo})}))});
  return gh("POST", `/repos/${estado.repo}/git/commits`,
    {message: mensagem, tree: arvore.sha, parents: [ref.object.sha]});
}
// o vídeo vai num ramo só dele (entrada/<canal>-<id>): a nuvem guarda na release e apaga o ramo, e o vídeo não fica
// para sempre no histórico do main (com 10 vídeos por dia, o repositório crescia uns 60 MB por dia)
async function gravarNoRamo(arquivos, mensagem, ramo) {
  const commit = await montarCommit(arquivos, mensagem);
  await gh("POST", `/repos/${estado.repo}/git/refs`, {ref: `refs/heads/${ramo}`, sha: commit.sha});
}
async function gravar(arquivos, mensagem) {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const commit = await montarCommit(arquivos, mensagem);
    try {
      await gh("PATCH", `/repos/${estado.repo}/git/refs/heads/${estado.ramo}`, {sha: commit.sha});
      return;
    } catch (e) {
      if (e.status !== 422 || tentativa === 3) throw e;
    }
  }
}
const json = (d) => JSON.stringify(d, null, 2);

// ---------- entrar ----------
async function entrar() {
  const chave = $("chave").value.trim();
  $("erro-entrar").hidden = true;
  if (!chave) return;
  estado.chave = chave;
  try {
    await gh("GET", "/user/repos?per_page=1");
    localStorage.setItem("canais-chave", chave);
    $("chave").value = "";
    await iniciar();
  } catch (e) {
    estado.chave = "";
    $("erro-entrar").textContent = "Não deu: " + e.message + (e.status === 401 ?
      ". Copie a chave inteira (começa com github_pat_) e cole de novo." : ""); $("erro-entrar").hidden = false;
  }
}

function mostrar(tela) {
  for (const id of ["tela-entrar", "tela-escolher", "tela-fila", "tela-criar", "tela-numeros", "tela-comentarios", "tela-horarios", "tela-monitor", "tela-agente"])
    $(id).hidden = id !== tela;
  const logado = tela.startsWith("tela-") && !["tela-entrar", "tela-escolher"].includes(tela);
  $("abas").hidden = !logado; $("botao-atualizar").hidden = !logado;
}

function escolher(titulo, opcoes, aoEscolher) {
  $("escolher-titulo").textContent = titulo;
  const lista = $("escolher-lista"); lista.replaceChildren();
  for (const o of opcoes)
    lista.append(el("button", {type: "button", classe: "cartao opcao", onclick: () => aoEscolher(o.valor)}, el("span", {texto: o.rotulo}), icone("direita")));
  mostrar("tela-escolher");
}

async function iniciar() {
  if (!estado.chave) return mostrar("tela-entrar");
  try {
    if (!estado.repo) {
      const repos = (await gh("GET", "/user/repos?per_page=100&sort=updated")).filter((r) => r.private);
      const filas = [];
      for (const r of repos) {
        const pasta = await gh("GET", `/repos/${r.full_name}/contents/perfis`);
        if (Array.isArray(pasta)) filas.push(r.full_name);
      }
      if (!filas.length) throw new Error("a chave não enxerga nenhum repositório de fila (confira o repositório escolhido na chave)");
      if (filas.length > 1)
        return escolher("Qual repositório?", filas.map((f) => ({rotulo: f, valor: f})), (v) => {
          estado.repo = v; localStorage.setItem("canais-repo", v); iniciar(); });
      estado.repo = filas[0]; localStorage.setItem("canais-repo", filas[0]);
    }
    const repo = await gh("GET", `/repos/${estado.repo}`);
    if (!repo) { localStorage.removeItem("canais-repo"); estado.repo = ""; return iniciar(); }
    estado.ramo = repo.default_branch || "main";
    if (!estado.canal) {
      const canais = (await listar("perfis")).filter((d) => d.type === "dir");
      const opcoes = [];
      for (const c of canais) {
        const p = await lerJson(`perfis/${c.name}/perfil.json`);
        if (p) opcoes.push({rotulo: p.nome || c.name, valor: c.name});
      }
      if (opcoes.length > 1)
        return escolher("Qual canal?", opcoes, (v) => { estado.canal = v; localStorage.setItem("canais-canal", v); iniciar(); });
      if (!opcoes.length) throw new Error("nenhum canal na nuvem ainda");
      estado.canal = opcoes[0].valor; localStorage.setItem("canais-canal", estado.canal);
    }
    await carregar();
    abrirAba(estado.aba);
  } catch (e) {
    if (e.status === 401) { sair(); return; }
    mostrar("tela-entrar"); $("erro-entrar").textContent = "Não deu: " + e.message; $("erro-entrar").hidden = false;
  }
}

function sair() {
  for (const k of ["canais-chave", "canais-repo", "canais-canal"]) localStorage.removeItem(k);
  Object.assign(estado, {chave: "", repo: "", canal: "", perfil: null, fila: []});
  mostrar("tela-entrar");
}

// ---------- dados do canal ----------
const base = () => `perfis/${estado.canal}`;

async function carregar() {
  aviso("Carregando…");
  // tudo ao mesmo tempo (2026-12-23): um pedido depois do outro, a abertura esperava uns 15 pedidos ao GitHub em fila
  const ler = (caminho) => lerJson(`${base()}/${caminho}`);
  const [perfil, lista, slots, publicados, celular, titulos, numeros, pedidos, respostas, monitor, revisar, episodios, criar, capas,
    diretor, conversaLida, conversaDono, triagem] =
    await Promise.all([ler("perfil.json"), listar(`${base()}/fila`), ler("controle/slots.json"), ler("controle/estado.json"),
      ler("controle/celular.json"), ler("controle/postados.json"), ler("controle/numeros.json"), ler("controle/pedidos.json"),
      ler("controle/respostas.json"), ler("controle/monitor.json"), ler("controle/revisar.json"),
      ler("controle/episodios-nuvem.json"),  // gravado pelo episodio.yml
      ler("controle/criar.json"), listar(`${base()}/capas`),
      ler("controle/diretor.json"), ler("controle/conversa.json"), ler("controle/conversa-dono.json"),  // o Carlos (conversa.js)
      ler("controle/comentarios.json")]);  // o Atendente: a resposta sugerida de cada comentário
  estado.perfil = perfil || {};
  $("canal-nome").textContent = estado.perfil.nome || estado.canal;
  const arquivos = lista.filter((a) => a.name.endsWith(".json"));
  estado.fila = (await Promise.all(arquivos.map(async (a) => ({nome: a.name, dados: await ler(`fila/${a.name}`)}))))
    .filter((i) => i.dados);
  estado.slots = slots || {};
  estado.publicados = publicados || {};
  estado.recebidos = (celular || {}).recebidos || [];
  estado.titulos = titulos || {};
  estado.numeros = numeros;
  estado.pedidos = pedidos || {};
  estado.respostas = respostas || {};
  estado.triagem = (triagem || {}).comentarios || {};
  estado.monitor = monitor;
  estado.revisarPedido = (revisar || {}).id || "";
  estado.episodios = episodios;
  estado.despertador = undefined;  // relido ao abrir a página do Publicador
  estado.criar = criar || {pedidos: []};
  estado.diretor = diretor; estado.conversa = conversaLida || {}; estado.conversaDono = conversaDono || {};
  estado.listaCapas = Object.fromEntries(capas.map((a) => [a.name, a.sha]));
  aviso("");
  desenharTudo();
}

function desenharTudo() { desenharFila(); desenharEnviar(); desenharNumeros(); desenharComentarios(); desenharHorarios(); desenharMonitor(); desenharCriar(); }

// ---------- agenda (o mesmo de darkops/agenda.py) ----------
const horarios = (p) => {
  const hs = [...new Set((p.horarios || []).map(String).filter((h) => /^\d{1,2}:\d{2}$/.test(h))
    .map((h) => h.padStart(5, "0")))].sort();
  return hs.length ? hs : ["12:00", "19:00"];
};
const diasDoCanal = (p) => Array.isArray(p.dias_postagem) ? p.dias_postagem.map(Number) : [0, 1, 2, 3, 4, 5, 6];
const fuso = (p) => FUSOS[p.mercado] || "America/Sao_Paulo";
function agoraNoFuso(tz, quando = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {timeZone: tz, year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(quando).map((x) => [x.type, x.value]));
  return `${partes.year}-${partes.month}-${partes.day} ${partes.hour}:${partes.minute}`;
}
function proximos(p, quantidade, slots = {}) {
  // o horário que já passou continua valendo por JANELA_SLOT_H horas enquanto estiver sem post (a nuvem ainda posta
  // nele): antes, entre 19h e o post das 19h05, a previsão pulava o vídeo da vez para o dia seguinte
  const agora = agoraNoFuso(fuso(p));
  const desde = agoraNoFuso(fuso(p), new Date(Date.now() - JANELA_SLOT_H * 3600e3));
  const [a, m, d] = desde.slice(0, 10).split("-").map(Number);
  const saida = [], dias = diasDoCanal(p), pausa = /^\d{4}-\d{2}-\d{2}$/.test(p.pausar_ate || "") ? p.pausar_ate : "";
  let passado = "";  // como agenda.slot_atual: só o ÚLTIMO horário que já passou, e só dentro da janela
  for (let n = 0; n < 62 && saida.length < quantidade; n++) {
    const dia = new Date(Date.UTC(a, m - 1, d + n, 12));
    const iso = dia.toISOString().slice(0, 10);
    if (!dias.includes((dia.getUTCDay() + 6) % 7) || (pausa && iso <= pausa)) continue;
    for (const h of horarios(p)) {
      const momento = `${iso} ${h}`;
      if (momento <= agora) { if (momento >= desde) passado = momento; }
      else if (saida.length < quantidade) saida.push(momento);
    }
  }
  if (passado && !slots[passado]) saida.unshift(passado);
  return saida.slice(0, quantidade);
}
function quandoLegivel(momento) {
  const [data, hora] = momento.split(" ");
  const dia = new Date(data + "T12:00:00Z");
  const hoje = agoraNoFuso(fuso(estado.perfil)).slice(0, 10);
  const amanha = new Date(Date.parse(hoje + "T12:00:00Z") + 864e5).toISOString().slice(0, 10);
  const ontem = new Date(Date.parse(hoje + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  const nome = data === hoje ? "hoje" : data === amanha ? "amanhã" : data === ontem ? "ontem" :
    `${DIAS[(dia.getUTCDay() + 6) % 7].toLowerCase()} ${data.slice(8, 10)}/${data.slice(5, 7)}`;
  return `${nome} ${hora}`;
}
const posicao = (d) => Number.isFinite(Number(d.posicao)) && d.posicao !== null && d.posicao !== undefined ? Number(d.posicao) : Infinity;
const agendado = (d) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(d.agendado_para || "") ? d.agendado_para : "";
// preso a uma data (agenda.vale_ate): passou do dia, não sai mais; nos últimos 3 dias do prazo, passa na frente
const valeAte = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d.vale_ate || "") ? d.vale_ate : "";
const foraDoPrazo = (d, dia) => !!valeAte(d) && valeAte(d) < dia && !agendado(d);
function ordemDeSaida() {
  return [...estado.fila].sort((x, y) => (agendado(x.dados) || "9") .localeCompare(agendado(y.dados) || "9") ||
    posicao(x.dados) - posicao(y.dados) || x.nome.localeCompare(y.nome));
}
function previsao() {
  // como agenda.escolher, sem o rodízio de assunto: agendados na hora deles, depois a ordem do dono e a da fila
  const restantes = ordemDeSaida().filter((i) => i.dados.aprovado === true);
  const quando = {};
  for (const momento of proximos(estado.perfil, 40, estado.slots)) {
    let i = restantes.findIndex((r) => agendado(r.dados) && agendado(r.dados) <= momento);
    const dia = momento.slice(0, 10), perto = new Date(Date.parse(dia + "T12:00:00Z") + 3 * 864e5).toISOString().slice(0, 10);
    const livre = (r) => !agendado(r.dados) && !foraDoPrazo(r.dados, dia);
    if (i < 0) {
      const vencendo = restantes.filter((r) => livre(r) && valeAte(r.dados) && valeAte(r.dados) <= perto)
        .sort((x, y) => valeAte(x.dados).localeCompare(valeAte(y.dados)))[0];
      i = vencendo ? restantes.indexOf(vencendo) : restantes.findIndex(livre);
    }
    if (i < 0) continue;
    quando[restantes[i].nome] = momento;
    restantes.splice(i, 1);
    if (!restantes.length) break;
  }
  return quando;
}
// a lista da aba: quem sai primeiro em cima. Pela ordem de ordemDeSaida, o agendado para sábado aparecia antes do que
// sai amanhã. Sem hora prevista (passou do prazo, fila muito comprida) fica no fim.
const naOrdem = (quando) => ordemDeSaida().filter((i) => i.dados.aprovado === true)
  .sort((x, y) => (quando[x.nome] || "9").localeCompare(quando[y.nome] || "9"));
// quanto falta para um horário (AAAA-MM-DD HH:MM no fuso do canal)
function falta(momento) {
  const ms = (s) => Date.parse(s.replace(" ", "T") + ":00Z");
  const min = Math.round((ms(momento) - ms(agoraNoFuso(fuso(estado.perfil)))) / 6e4);
  if (min <= 0) return "saindo agora";
  if (min < 60) return `em ${min} min`;
  if (min < 24 * 60) return `em ${Math.floor(min / 60)} h` + (min % 60 ? ` ${min % 60} min` : "");
  const dias = Math.round(min / 1440);
  return dias === 1 ? "em 1 dia" : `em ${dias} dias`;
}
const tituloDe = (d) => ((d.metadados || {}).youtube_shorts || {}).titulo || d.titulo || d.slug || "(sem título)";

// ---------- Fila ----------
function desenharFila() {
  const quando = previsao();
  const ordem = ordemDeSaida();
  const marcas = {};
  for (const i of ordem) { const s = (i.dados.pronto || {}).sha256; if (s) marcas[s] = (marcas[s] || 0) + 1; }
  const aprovados = naOrdem(quando), esperando = ordem.filter((i) => i.dados.aprovado !== true);
  const livres = aprovados.filter((i) => !agendado(i.dados));
  $("fila-contagem").textContent = [aprovados.length === 1 ? "1 aprovado" : `${aprovados.length} aprovados`,
    esperando.length ? `${esperando.length} para aprovar` : ""].filter(Boolean).join(" · ");
  const proximo = ordem.find((i) => quando[i.nome] && Object.values(quando).sort()[0] === quando[i.nome]);
  const fim = Object.values(quando).sort().pop();
  const porDia = horarios(estado.perfil).length;
  const stat = (valor, texto) => el("div", {classe: "hero-stat"}, el("b", {texto: valor}), el("span", {texto}));
  const momento = proximo ? quando[proximo.nome] : "";
  const [diaProximo, horaProximo] = momento ? separarHora(quandoLegivel(momento)) : ["", ""];
  const resumo = $("resumo"); resumo.replaceChildren(
    el("div", {classe: "hero-topo"},
      el("div", {classe: "hero-texto"},
        el("div", {classe: "rotulo", texto: "Próximo post"}),
        proximo ? el("div", {classe: "hero-linha"}, el("span", {classe: "hero-dia", texto: diaProximo}),
          el("span", {classe: "hero-hora", texto: horaProximo})) : el("div", {classe: "hero-vazio", texto: "Nada na fila"}),
        proximo ? el("div", {classe: "hero-conta", texto: falta(momento)}) : null,
        el("div", {classe: "hero-titulo", texto: proximo ? tituloDe(proximo.dados) : "Aprove um vídeo ou peça um à IA na aba Criar."}),
        proximo ? postarAgoraOuPedido(proximo) : null),
      proximo ? capaDaFila(proximo.dados.slug || proximo.nome.replace(/^\d+-|\.json$/g, ""), "capa-hero" + (proximo.dados.formato === "longo" ? " deitada" : "")) : null),
    el("div", {classe: "hero-stats"},
      stat(String(aprovados.length), "aprovados"),
      stat(fim ? `${fim.slice(8, 10)}/${fim.slice(5, 7)}` : "–", "fila até"),
      stat(String(porDia), "por dia")),
    resumoDeHoje() || "");  // sem números ainda, replaceChildren(null) escrevia "null" na tela
  const cartao = (item, numero) => {
    const d = item.dados, sai = quando[item.nome], marcado = agendado(d), episodio = d.formato === "longo";
    // quem fez, quando sai e quanto dura numa linha só; cor só no que pede atenção
    const meta = el("div", {classe: "meta"},
      ehDaIA(d) ? el("span", {classe: "etiqueta ia", texto: d.pedido_celular ? "IA · seu pedido" : "IA"}) :
        d.tipo === "pronto" ? el("span", {classe: "etiqueta", texto: "seu vídeo"}) : null,
      episodio ? el("span", {classe: "etiqueta", texto: "episódio"}) : null,
      sai && sai !== marcado ? el("span", {}, "sai ", el("span", {classe: "hora", texto: quandoLegivel(sai)})) : null,
      marcado ? el("span", {}, "agendado para ", el("span", {classe: "hora", texto: quandoLegivel(marcado)})) : null,
      d.duracao_s ? el("span", {texto: `${Math.round(d.duracao_s)} s`}) : null);
    const avisos = el("div", {classe: "etiquetas"},
      d.duracao_s > LONGO_S && !episodio ? el("span", {classe: "etiqueta espera", texto: "longo para o canal"}) : null,
      !valeAte(d) ? null : foraDoPrazo(d, agoraNoFuso(fuso(estado.perfil)).slice(0, 10)) ?
        el("span", {classe: "etiqueta alerta", texto: "passou da data, não sai"}) :
        el("span", {classe: "etiqueta", texto: `vale até ${valeAte(d).slice(8, 10)}/${valeAte(d).slice(5, 7)}`}),
      marcas[(d.pronto || {}).sha256] > 1 ? el("span", {classe: "etiqueta alerta", texto: "repetido"}) : null);
    const botao = (nome, rotulo, acao, desligado) => {
      const b = el("button", {type: "button", "aria-label": rotulo, title: rotulo, onclick: acao}, icone(nome));
      b.disabled = !!desligado;
      return b;
    };
    const acoes = el("div", {classe: "acoes"},
      el("button", {type: "button", classe: "aprovar " + (d.aprovado ? "ligado" : "desligado"),
        "aria-label": d.aprovado ? "Tirar aprovação" : "Aprovar", onclick: () => mudarAprovacao(item, !d.aprovado)},
        d.aprovado ? icone("certo") : null, d.aprovado ? "Aprovado" : "Aprovar"),
      el("div", {classe: "mover"},
        // cada botão só aparece onde faz alguma coisa: sem aprovação não há vez, e o agendado já tem a hora dele
        ...(!numero ? [] : marcado ? [el("button", {type: "button", classe: "com-texto", texto: "Tirar a hora marcada", onclick: () => desagendar(item)})] : [
          botao("cima", "Subir", () => mover(item, -1), item === livres[0]),
          botao("baixo", "Descer", () => mover(item, 1), item === livres[livres.length - 1]),
          botao("primeiro", "Postar primeiro", () => mover(item, -livres.length), item === livres[0])]),
        botao("lapis", "Mudar o título", () => editarTitulo(item))));
    return el("div", {classe: "cartao item" + (item === proximo ? " vez" : "")},
      el("div", {classe: "linha-item"}, numero ? el("span", {classe: "numero", texto: String(numero)}) : null,
        el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: tituloDe(d)}), meta),
        capaDaFila(d.slug || item.nome.replace(/^\d+-|\.json$/g, ""), "capa-fila" + (episodio ? " deitada" : ""))),
      avisos, acoes);
  };
  $("fila-espera").hidden = !esperando.length;
  $("fila-espera-lista").replaceChildren(...esperando.map((i) => cartao(i)));
  const lista = $("fila-lista"); lista.replaceChildren(...aprovados.map((i, n) => cartao(i, n + 1)));
  if (!aprovados.length && ordem.length) lista.append(el("p", {classe: "suave", texto: "Nenhum vídeo aprovado: nada sai até você aprovar um."}));
  if (!ordem.length) lista.append(el("p", {classe: "suave", texto: "A fila está vazia. Peça um vídeo à IA ou envie o seu na aba Criar."}));
}

// Postar agora (pedido do dono em 2026-12-26): os horários seguem normais e o vídeo da vez sai já. O celular não tem
// a chave do YouTube: grava `postar_agora` no perfil e o push acorda a nuvem (celular.acordar), que posta com as travas
// de sempre (agenda.pedido_agora vira um horário extra, uma vez só)
const PEDIDO_RECENTE_MIN = 15;
function postarAgoraOuPedido(item) {
  const pedido = Date.parse(estado.perfil.postar_agora || "");
  if (pedido && Date.now() - pedido < PEDIDO_RECENTE_MIN * 60e3) {
    const hora = new Date(pedido).toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"});
    return el("div", {classe: "hero-pedido", texto: `Pedido enviado às ${hora}: a nuvem posta em alguns minutos.`});
  }
  return el("button", {type: "button", classe: "hero-postar", onclick: () => postarAgora(item)}, icone("cima"), "Postar agora");
}
async function postarAgora(item) {
  const pergunta = `Postar agora no YouTube o vídeo “${tituloDe(item.dados)}”?\n\nOs horários continuam normais: ` +
    "o próximo sai no horário dele, com o vídeo seguinte da fila.";
  if (!confirm(pergunta)) return;
  const p = {...estado.perfil, postar_agora: new Date().toISOString().slice(0, 19) + "Z"};
  aviso("Pedindo para a nuvem…");
  try {
    await gravar([{caminho: `${base()}/perfil.json`, conteudo: json(p) + "\n"}], "celular: postar agora");
    estado.perfil = p; desenharFila();
    aviso("Pedido enviado: a nuvem posta em alguns minutos.");
  } catch (e) { aviso("Não deu para pedir: " + e.message, true); }
}

// capa pequena do vídeo (perfis/<canal>/capas/<slug>.jpg, feita pelo PC ou pela nuvem): entra como data: (CSP)
// capa pelo YouTube: sem internet, fica o quadro vazio no lugar do ícone de imagem quebrada
const capaDoYoutube = (id, classe = "capa-fila") => el("img", {classe, alt: "", loading: "lazy",
  src: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`, onerror: (ev) => ev.target.replaceWith(el("span", {classe}))});
function capaDaFila(slug, classe = "capa-fila") {
  const nome = `${slug}.jpg`, sha = (estado.listaCapas || {})[nome];
  if (!sha) return null;
  const img = el("img", {classe, alt: "", onload: (ev) => { if (ev.target.naturalWidth > ev.target.naturalHeight) ev.target.classList.add("deitada"); }});
  const pronta = estado.capas[sha];
  if (pronta) img.src = pronta;
  else (estado.capas[sha + ":carregando"] ||= gh("GET", `/repos/${estado.repo}/contents/${base()}/capas/${encodeURIComponent(nome)}?ref=${estado.ramo}`)
    .then((d) => { if (d && d.content) estado.capas[sha] = "data:image/jpeg;base64," + d.content.replace(/\n/g, ""); return estado.capas[sha]; })
    .catch(() => null)).then((src) => { if (src) img.src = src; });
  return img;
}

// o dia de hoje no canal: vídeos que saíram, visualizações deles e comentários esperando resposta
const diaNoCanal = (iso) => agoraNoFuso(fuso(estado.perfil), new Date(iso)).slice(0, 10);
const textoDe = (c) => String(c.texto || "").trim();
function semResposta() {
  return ((estado.numeros || {}).comentarios || []).filter((c) => !c.do_canal && !c.resposta && textoDe(c) &&
    !(estado.pedidos.respostas || []).some((r) => r.comentario === c.id && (!estado.respostas[r.id] || estado.respostas[r.id].ok)));
}
function resumoDeHoje() {
  const n = estado.numeros;
  if (!n) return null;
  const hoje = agoraNoFuso(fuso(estado.perfil)).slice(0, 10);
  const deHoje = (n.videos || []).filter((v) => v.publicado && diaNoCanal(v.publicado) === hoje);
  const views = deHoje.reduce((a, v) => a + (v.views || 0), 0);
  const novos = (n.comentarios || []).filter((c) => !c.do_canal && c.quando && diaNoCanal(c.quando) === hoje).length;
  const esperando = semResposta().length;
  const partes = [deHoje.length ? `${deHoje.length} ${deHoje.length === 1 ? "vídeo" : "vídeos"} no ar · ${fmt(views)} visualizações` :
    "nenhum vídeo saiu ainda", `${novos} ${novos === 1 ? "comentário novo" : "comentários novos"}`];
  return el("button", {type: "button", classe: "hero-hoje", onclick: () => abrirAba(esperando ? "comentarios" : "numeros")},
    el("span", {classe: "rotulo", texto: "Hoje"}),
    el("span", {classe: "hero-hoje-dir"}, esperando ? `${esperando} sem resposta` : "", icone("direita")),
    el("span", {classe: "hero-hoje-texto", texto: partes.join(" · ")}),
    n.atualizado ? el("span", {classe: "suave-escuro", texto: "números de " + quandoLegivel(n.atualizado)}) : null);
}

async function salvarFila(itens, mensagem) {
  aviso("Salvando…");
  try {
    await gravar(itens.map((i) => ({caminho: `${base()}/fila/${i.nome}`, conteudo: json(i.dados)})), mensagem);
    aviso("Salvo. A nuvem já segue a mudança.");
  } catch (e) { aviso("Não salvou: " + e.message, true); await carregar(); return; }
  desenharFila();
}
async function mudarAprovacao(item, valor) {
  if (!valor && !confirm(`Tirar a aprovação de "${tituloDe(item.dados)}"? Ele não sai até aprovar de novo.`)) return;
  item.dados.aprovado = valor;
  await salvarFila([item], `celular: ${valor ? "aprovar" : "tirar aprovação de"} ${item.nome}`);
}
async function mover(item, passo) {
  // a ordem da tela passa a ser a do dono, como na aba Postagem do Estúdio
  const ordem = naOrdem(previsao()).filter((i) => !agendado(i.dados));
  const de = ordem.indexOf(item);
  if (de < 0) return;
  const para = Math.max(0, Math.min(ordem.length - 1, de + passo));
  if (para === de) return;
  ordem.splice(para, 0, ordem.splice(de, 1)[0]);
  const mudados = [];
  ordem.forEach((i, n) => { if (i.dados.posicao !== n + 1) { i.dados.posicao = n + 1; mudados.push(i); } });
  await salvarFila(mudados, "celular: ordem da fila");
}
async function desagendar(item) {
  if (!confirm(`Tirar a hora marcada (${quandoLegivel(agendado(item.dados))}) de "${tituloDe(item.dados)}"? Ele volta para a fila comum.`)) return;
  delete item.dados.agendado_para;
  await salvarFila([item], `celular: tirar o horário de ${item.nome}`);
}
async function editarTitulo(item) {
  const atual = tituloDe(item.dados);
  const novo = (prompt("Título do YouTube (até 100 letras):", atual) || "").trim().slice(0, 100);
  if (!novo || novo === atual) return;
  item.dados.titulo = novo;
  item.dados.metadados = item.dados.metadados || {};
  item.dados.metadados.youtube_shorts = {...(item.dados.metadados.youtube_shorts || {}), titulo: novo};
  await salvarFila([item], `celular: título de ${item.nome}`);
}

// ---------- Enviar ----------
function desenharEnviar() {
  const regras = estado.perfil.regras_serie;
  $("regras").hidden = !regras;
  $("regras-texto").textContent = regras || "";
  const lista = $("recebidos"); lista.replaceChildren();
  for (const r of estado.recebidos.slice(0, 10))
    lista.append(el("div", {classe: "cartao recebido"},
      el("span", {classe: "status " + (r.ok ? "ok" : "erro"), "aria-hidden": "true"}, icone(r.ok ? "certo" : "x")),
      el("div", {classe: "item"},
        el("div", {classe: "titulo-item", texto: r.titulo || r.arquivo || "vídeo"}),
        el("div", {classe: r.ok ? "ok-texto" : "erro", texto: r.ok ? `na fila${r.aprovado ? ", aprovado" : ", esperando aprovação"} · ${r.quando}` : `recusado: ${r.motivo}`}))));
  if (!estado.recebidos.length) lista.append(el("p", {classe: "suave", texto: "Nada enviado pelo celular ainda."}));
}

function lerBase64(arquivo) {
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(",", 2)[1]);
    leitor.onerror = () => falha(new Error("não consegui ler o vídeo do celular"));
    leitor.readAsDataURL(arquivo);
  });
}
function enviarBlob(b64, progresso) {
  // XMLHttpRequest porque o fetch não mostra o andamento do envio
  return new Promise((ok, falha) => {
    const x = new XMLHttpRequest();
    x.open("POST", `${API}/repos/${estado.repo}/git/blobs`);
    x.setRequestHeader("Authorization", "Bearer " + estado.chave);
    x.setRequestHeader("Accept", "application/vnd.github+json");
    x.setRequestHeader("Content-Type", "application/json");
    x.upload.onprogress = (e) => e.lengthComputable && progresso(e.loaded / e.total);
    x.onload = () => x.status === 201 ? ok(JSON.parse(x.responseText).sha) :
      falha(new Error(x.status === 403 ? "a chave não tem permissão de escrever" : `GitHub respondeu ${x.status}`));
    x.onerror = () => falha(new Error("a internet caiu no meio do envio"));
    x.send(JSON.stringify({content: b64, encoding: "base64"}));
  });
}
async function enviar() {
  const arquivo = $("video").files[0];
  const titulo = $("titulo").value.trim();
  const caixa = $("envio-estado");
  const mostrarEstado = (texto, erro = false) => { caixa.hidden = false; caixa.textContent = texto; caixa.classList.toggle("erro", erro); };
  if (!arquivo) return mostrarEstado("Escolha o vídeo.", true);
  if (!titulo) return mostrarEstado("Escreva o título.", true);
  if (arquivo.size > TAMANHO_MAX) return mostrarEstado("O vídeo passa de 95 MB. Exporte em 1080p para ficar menor.", true);
  $("botao-enviar").disabled = true;
  try {
    mostrarEstado("Lendo o vídeo…");
    const b64 = await lerBase64(arquivo);
    const sha = await enviarBlob(b64, (f) => mostrarEstado(`Enviando… ${Math.round(f * 100)}%`));
    mostrarEstado("Guardando na nuvem…");
    const id = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14) + "-" + Math.random().toString(36).slice(2, 6);
    const ext = /\.mov$/i.test(arquivo.name) ? "mov" : "mp4";
    await gravarNoRamo([
      {caminho: `entrada/${estado.canal}/${id}.${ext}`, sha},
      {caminho: `entrada/${estado.canal}/${id}.json`, conteudo: json({titulo, descricao: $("descricao").value.trim(),
        aprovar: $("aprovar").checked, arquivo: arquivo.name, enviado_em: new Date().toISOString()})},
    ], `celular: vídeo novo (${titulo.slice(0, 60)})`, `entrada/${estado.canal}-${id}`);
    $("video").value = ""; $("titulo").value = ""; $("descricao").value = ""; contarTitulo(); mostrarPrevia();
    mostrarEstado("Enviado. A nuvem confere o vídeo e põe na fila em 1 a 2 minutos. O resultado aparece em Recebidos.");
    esperarRecebido(id);
  } catch (e) {
    mostrarEstado("Não enviou: " + e.message, true);
  } finally { $("botao-enviar").disabled = false; }
}
async function esperarRecebido(id, tentativa = 0) {
  if (tentativa > 20) return;
  setTimeout(async () => {
    const antes = estado.recebidos.length ? estado.recebidos[0].quando + estado.recebidos[0].titulo : "";
    const novos = (await lerJson(`${base()}/controle/celular.json`) || {}).recebidos || [];
    const agora = novos.length ? novos[0].quando + novos[0].titulo : "";
    if (agora && agora !== antes) { await carregar(); aviso(novos[0].ok ? "Vídeo na fila" : "Vídeo recusado: " + novos[0].motivo, !novos[0].ok); }
    else esperarRecebido(id, tentativa + 1);
  }, 15000);
}
function contarTitulo() { $("titulo-conta").textContent = `${$("titulo").value.length}/100`; }

// prévia do vídeo escolhido: nome do arquivo, duração e formato, antes de escrever o título (em 2026-12-03 cinco
// vídeos foram com o texto um do outro porque a escolha do arquivo e o título não batiam)
let previaUrl = "";
function mostrarPrevia() {
  const arquivo = $("video").files[0];
  if (previaUrl) { URL.revokeObjectURL(previaUrl); previaUrl = ""; }
  $("previa").hidden = !arquivo;
  $("arquivo-nome").textContent = arquivo ? "Trocar vídeo" : "Escolher vídeo";
  if (!arquivo) return;
  $("previa-nome").textContent = arquivo.name;
  const info = $("previa-info"); info.replaceChildren(el("span", {classe: "etiqueta", texto: `${(arquivo.size / 1048576).toFixed(1)} MB`}));
  const video = $("previa-video");
  previaUrl = URL.createObjectURL(arquivo);
  video.onloadedmetadata = () => {
    const s = Math.round(video.duration || 0), vertical = video.videoHeight > video.videoWidth;
    info.append(
      el("span", {classe: s > LONGO_S ? "etiqueta espera" : "etiqueta ok", texto: `${s} s` + (s > LONGO_S ? " · longo para o canal" : "")}),
      el("span", {classe: vertical ? "etiqueta ok" : "etiqueta alerta", texto: vertical ? "vertical" : "não é vertical"}));
    try { video.currentTime = Math.min(0.5, (video.duration || 1) / 2); } catch { /* alguns celulares não deixam */ }
  };
  video.src = previaUrl;
}

// ---------- Números (controle/numeros.json, gravado pela nuvem: celular.py numeros) ----------
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
const curto = (n) => n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " mi" : n >= 1e4 ? Math.round(n / 1e3) + " mil" : fmt(n);
function haQuanto(iso) {
  const min = Math.max(0, (Date.now() - Date.parse(iso)) / 6e4);
  if (min < 60) return "há pouco";
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
  const d = Math.round(min / 1440);
  return d === 1 ? "ontem" : `há ${d} dias`;
}
const media = (xs) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;

function kpi(rotulo, valor, detalhe) {
  return el("div", {classe: "cartao kpi"}, el("div", {classe: "rotulo", texto: rotulo}),
    el("div", {classe: "kpi-valor", texto: valor}), detalhe ? el("div", {classe: "suave", texto: detalhe}) : null);
}

// ---------- gráfico das visualizações por dia ----------
// escala "redonda" para as linhas de grade: degraus de 1, 2 ou 5 vezes uma potência de 10, uns 4 até o topo (a barra
// mais alta fica perto do teto, sem um vão vazio em cima)
function escala(maximo) {
  const bruto = Math.max(1, maximo / 4), potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max(1, [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= bruto));
  return {passo, topo: Math.max(passo, Math.ceil(maximo / passo) * passo)};
}
// o eixo inteiro num estilo só: por extenso até 9.999 ("2.0"), depois "10 mil"
const rotuloEscala = (v, topo) => !v ? "0" : topo >= 1e6 ? `${(v / 1e6).toLocaleString("pt-BR")} mi` :
  topo >= 1e4 ? `${(v / 1e3).toLocaleString("pt-BR")} mil` : fmt(v);
const SEMANA = [["no", "domingo"], ["na", "segunda"], ["na", "terça"], ["na", "quarta"], ["na", "quinta"], ["na", "sexta"], ["no", "sábado"]];
const diaCurto = (dia) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
const diaDaSemana = (dia) => SEMANA[new Date(dia + "T12:00:00Z").getUTCDay()];
const inscritosTexto = (k) => k ? ` · +${fmt(k)} ${k === 1 ? "inscrito" : "inscritos"}` : "";

// Tocar (ou arrastar o dedo) numa barra mostra aquele dia; sem toque, a leitura é a semana contra a anterior. Com o
// teclado, as setas andam pelos dias e o Esc volta à semana. Cada número também está na tabela embaixo: o toque
// nunca é o único caminho até ele.
function graficoDias(dias) {
  const n = dias.length, melhor = Math.max(...dias.map((d) => d.views)), {passo, topo} = escala(melhor);
  const soma = (xs, campo) => xs.reduce((a, d) => a + (d[campo] || 0), 0);
  const semana = dias.slice(-7), anterior = n >= 14 ? dias.slice(-14, -7) : [];
  const ate = dias[n - 1].dia, atraso = (Date.parse(diaNoCanal(new Date().toISOString())) - Date.parse(ate)) / 864e5;
  const leitura = el("div", {classe: "leitura", "aria-live": "polite"});
  const grade = el("div", {classe: "grade", "aria-hidden": "true"}), barras = el("div", {classe: "barras", "aria-hidden": "true"});
  for (let v = 0; v <= topo; v += passo) {
    const linha = el("div", {classe: "grade-linha" + (v ? "" : " base")}, el("span", {texto: rotuloEscala(v, topo)}));
    linha.style.bottom = `${v / topo * 100}%`;
    grade.append(linha);
  }
  for (const [i, d] of dias.entries()) {
    const barra = el("div", {classe: "barra" + (i >= n - 7 ? " recente" : "")});
    barra.style.height = d.views ? `max(2px, ${d.views / topo * 100}%)` : "0";
    barras.append(barra);
  }
  const plot = el("div", {classe: "plot", tabindex: "0", role: "group",
    "aria-label": "Visualizações por dia. Toque numa barra ou use as setas para ver cada dia."}, grade, barras);

  let escolhido = null, arrastando = false;
  function mostrar(i) {
    escolhido = i;
    barras.classList.toggle("com-escolha", i !== null);
    for (const [k, b] of [...barras.children].entries()) b.classList.toggle("escolhida", k === i);
    if (i === null) {
      const total = soma(semana, "views"), antes = soma(anterior, "views");
      const pct = antes ? Math.round((total - antes) / antes * 100) : null;
      // nada nulo vai para o replaceChildren: ele escreveria "null" na tela
      leitura.replaceChildren(...[el("div", {classe: "leitura-valor", texto: fmt(total)}),
        el("div", {classe: "leitura-texto", texto: `visualizações em 7 dias, até ${diaCurto(ate)}${inscritosTexto(soma(semana, "inscritos"))}`}),
        pct === null ? null : !pct ? el("span", {classe: "etiqueta", texto: "o mesmo que nos 7 dias anteriores"}) :
          el("span", {classe: "etiqueta " + (pct > 0 ? "ok" : "espera")}, icone(pct > 0 ? "tendencia" : "queda"),
            `${fmt(Math.abs(pct))}% ${pct > 0 ? "a mais" : "a menos"} que nos 7 dias anteriores`)].filter(Boolean));
      return;
    }
    const d = dias[i], [prep, nome] = diaDaSemana(d.dia);
    leitura.replaceChildren(...[el("div", {classe: "leitura-valor", texto: fmt(d.views)}),
      el("div", {classe: "leitura-texto", texto: `visualizações ${prep} ${nome}, ${diaCurto(d.dia)}${inscritosTexto(d.inscritos)}`}),
      d.views === melhor ? el("span", {classe: "etiqueta", texto: "o melhor dia do gráfico"}) : null].filter(Boolean));
  }
  const indice = (ev) => {
    const r = barras.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.floor((ev.clientX - r.left) / r.width * n)));
  };
  plot.addEventListener("pointerdown", (ev) => {
    const i = indice(ev);
    if (ev.pointerType !== "mouse" && i === escolhido) { mostrar(null); return; }  // tocar de novo no mesmo dia volta à semana
    arrastando = true;
    mostrar(i);
  });
  plot.addEventListener("pointermove", (ev) => {
    if (!arrastando && ev.pointerType !== "mouse") return;
    const i = indice(ev);
    if (i !== escolhido) mostrar(i);
  });
  for (const fim of ["pointerup", "pointercancel"]) plot.addEventListener(fim, () => { arrastando = false; });
  plot.addEventListener("pointerleave", (ev) => { arrastando = false; if (ev.pointerType === "mouse") mostrar(null); });
  plot.addEventListener("keydown", (ev) => {
    const ultimo = n - 1, ir = {ArrowLeft: escolhido === null ? ultimo : Math.max(0, escolhido - 1),
      ArrowRight: escolhido === null ? ultimo : Math.min(ultimo, escolhido + 1), Home: 0, End: ultimo, Escape: null}[ev.key];
    if (ir === undefined) return;
    ev.preventDefault();
    mostrar(ir);
  });
  mostrar(null);

  // o eixo de baixo com o primeiro dia, o do meio e o último, cada um embaixo da própria barra
  const eixo = el("div", {classe: "eixo", "aria-hidden": "true"});
  for (const i of new Set([0, Math.floor((n - 1) / 2), n - 1])) {
    const rotulo = el("span", {classe: i === 0 ? "primeiro" : i === n - 1 ? "ultimo" : "", texto: diaCurto(dias[i].dia)});
    if (i && i < n - 1) rotulo.style.left = `${(i + 0.5) / n * 100}%`;
    eixo.append(rotulo);
  }
  const dica = el("p", {classe: "dica-toque", texto: matchMedia("(hover: hover)").matches ?
    "Passe o mouse nas barras para ver cada dia." : "Toque numa barra para ver o dia."});
  if (atraso >= 2) dica.append(` O YouTube conta os dias com atraso: o que saiu depois de ${diaCurto(ate)} ainda não está aqui.`);
  const tabela = el("details", {classe: "dias-tabela"}, el("summary", {texto: "Ver os números de cada dia"}),
    el("table", {},
      el("thead", {}, el("tr", {}, el("th", {scope: "col", texto: "Dia"}), el("th", {scope: "col", texto: "Visualizações"}),
        el("th", {scope: "col", texto: "Inscritos"}))),
      el("tbody", {}, ...[...dias].reverse().map((d) => el("tr", {},
        el("th", {scope: "row", texto: `${diaDaSemana(d.dia)[1]}, ${diaCurto(d.dia)}`}),
        el("td", {texto: fmt(d.views)}), el("td", {texto: d.inscritos ? `+${fmt(d.inscritos)}` : "0"}))))));
  return [leitura, plot, eixo, dica, tabela];
}

function desenharNumeros() {
  const n = estado.numeros;
  const kpis = $("numeros-kpis"), grafico = $("numeros-grafico"), lista = $("numeros-videos"), dica = $("numeros-dica");
  for (const c of [kpis, grafico, lista, dica]) c.replaceChildren();
  $("numeros-aviso").hidden = true; dica.hidden = true;
  if (!n) {
    $("numeros-quando").textContent = "";
    grafico.append(el("p", {classe: "suave", texto: "Os números chegam na próxima rodada da nuvem (no máximo 30 minutos depois de um horário de postagem)."}));
    return;
  }
  $("numeros-quando").textContent = n.atualizado ? "atualizado " + quandoLegivel(n.atualizado) : "";
  if (n.erro || n.aviso) { $("numeros-aviso").textContent = n.erro || n.aviso; $("numeros-aviso").hidden = false; }
  const videos = n.videos || [], canal = n.canal || {};
  const somaViews = videos.reduce((a, v) => a + (v.views || 0), 0);
  const curtidas = videos.reduce((a, v) => a + (v.curtidas || 0), 0);
  // "ficaram": visualizações engajadas / visualizações (o mais perto de "visualizados x deslizados" que a API dá)
  const medidos = videos.filter((v) => v.ficaram_pct !== undefined);
  // com menos de 100 visualizações a porcentagem é sorte: vai para o fim da lista
  const retido = (v) => v.ficaram_pct === undefined ? -2 : v.views < 100 ? v.ficaram_pct / 1000 - 1 : v.ficaram_pct;
  const ficaram = medidos.length ? Math.round(medidos.reduce((a, v) => a + v.ficaram_pct * v.views, 0) /
    Math.max(1, medidos.reduce((a, v) => a + v.views, 0))) : null;
  // os inscritos ganhos na última semana com dados (o YouTube entrega os dias com uns 2 de atraso)
  const novos = (n.dias || []).slice(-7).reduce((a, d) => a + (d.inscritos || 0), 0);
  kpis.append(kpi("Inscritos", fmt(canal.inscritos), novos ? `+${fmt(novos)} em 7 dias` : null),
    kpi("Visualizações", curto(somaViews), `${videos.length} vídeos · ${fmt(curtidas)} curtidas`),
    kpi("Ficaram", ficaram === null ? "—" : `${ficaram}%`, "não deslizaram no começo"));

  // visualizações por dia (o YouTube entrega com uns 2 dias de atraso)
  // os dias zerados do começo (antes do canal ter público) só empurravam as barras para o canto
  const ultimos = (n.dias || []).slice(-28), dias = ultimos.slice(Math.max(0, ultimos.findIndex((d) => d.views > 0)));
  const maximo = Math.max(0, ...dias.map((d) => d.views));
  grafico.append(el("div", {classe: "grafico-topo"}, el("b", {texto: "Visualizações por dia"}),
    maximo ? el("span", {classe: "grafico-legenda", texto: "últimos 7 dias"}) : null));
  if (!maximo) {
    grafico.append(el("p", {classe: "suave", texto: "O YouTube ainda não entregou os números por dia (demora uns 2 dias)."}));
  } else {
    grafico.append(...graficoDias(dias));
  }

  // a regra que os números do canal já mostraram: vídeo curto vai mais longe
  const curtos = videos.filter((v) => v.duracao_s && v.duracao_s <= LONGO_S), longos = videos.filter((v) => v.duracao_s > LONGO_S);
  const frases = [];
  // os vídeos que mais seguraram o público são o modelo para os próximos
  const modelo = [...medidos].filter((v) => v.views >= 100).sort((a, b) => b.ficaram_pct - a.ficaram_pct).slice(0, 3);
  if (modelo.length >= 2)
    frases.push(`Os que mais seguraram: ${modelo.map((v) => `"${v.titulo.replace(/ ?#shorts/i, "")}" (${v.ficaram_pct}%)`).join(", ")}. Faça os próximos no jeito deles.`);
  if (curtos.length && longos.length)
    frases.push(`Vídeos de até ${LONGO_S} s: ${fmt(media(curtos.map((v) => v.views)))} visualizações em média; acima de ${LONGO_S} s: ${fmt(media(longos.map((v) => v.views)))}.`);
  if (frases.length) {
    dica.hidden = false;
    dica.append(el("div", {classe: "rotulo", texto: "O que os números dizem"}), ...frases.map((f) => el("p", {texto: f})));
  }

  const ordem = [...videos].sort(estado.ordemNumeros === "views" ? (a, b) => b.views - a.views :
    estado.ordemNumeros === "ficaram" ? (a, b) => retido(b) - retido(a) :
    (a, b) => (b.publicado || "").localeCompare(a.publicado || ""));
  const melhor = Math.max(0, ...videos.map((v) => v.views));
  for (const v of ordem) {
    const metricas = el("div", {classe: "metricas"},
      el("span", {title: "visualizações"}, icone("olho"), fmt(v.views)),
      el("span", {title: "curtidas"}, icone("coracao"), fmt(v.curtidas)),
      el("span", {title: "comentários"}, icone("balao"), fmt(v.comentarios)),
      v.duracao_s ? el("span", {title: "duração"}, icone("relogio"), `${v.duracao_s} s`) : null);
    const etiquetas = el("div", {classe: "etiquetas"},
      v.views === melhor && melhor ? el("span", {classe: "etiqueta ok", texto: "o mais visto"}) : null,
      v.ficaram_pct !== undefined ? el("span", {classe: v.ficaram_pct >= 60 ? "etiqueta ok" : v.ficaram_pct < 45 ? "etiqueta espera" : "etiqueta",
        texto: `ficaram ${v.ficaram_pct}%`}) : null,
      v.retencao_pct !== undefined ? el("span", {classe: "etiqueta", texto: `retenção ${String(v.retencao_pct).replace(".", ",")}%`}) : null,
      v.inscritos ? el("span", {classe: "etiqueta ok", texto: `+${fmt(v.inscritos)} ${v.inscritos === 1 ? "inscrito" : "inscritos"}`}) : null,
      v.duracao_s > LONGO_S ? el("span", {classe: "etiqueta espera", texto: "longo"}) : null);
    const capa = capaDoYoutube(v.id, "capa");
    lista.append(el("a", {classe: "cartao video link", href: `https://youtu.be/${encodeURIComponent(v.id)}`, target: "_blank", rel: "noopener noreferrer"},
      capa,
      el("div", {classe: "item"},
        el("div", {classe: "titulo-item", texto: v.titulo.replace(/ ?#shorts/i, "")}),
        el("div", {classe: "suave pequeno", texto: v.publicado ? "postado " + haQuanto(v.publicado) : ""}),
        metricas, etiquetas)));
  }
  if (!ordem.length) lista.append(el("p", {classe: "suave", texto: "Nenhum vídeo no canal ainda."}));
}

// ---------- Comentários e "Atualizar agora" ----------
// O celular não tem a chave do YouTube: ele grava o pedido em controle/pedidos.json e o workflow "celular" da nuvem
// publica com o login dos Secrets (darkops/celular.py responder) e lê os números de novo, em 1 a 2 minutos.
const idNovo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function gravarPedido(mudar, mensagem) {
  const caminho = `${base()}/controle/pedidos.json`;
  const pedidos = await lerJson(caminho) || {};
  const feitos = await lerJson(`${base()}/controle/respostas.json`) || {};
  // o arquivo guarda só o que a nuvem ainda não publicou (e os 20 últimos, para mostrar "enviando")
  pedidos.respostas = (pedidos.respostas || []).filter((r) => !feitos[r.id]).slice(-20);
  mudar(pedidos);
  await gravar([{caminho, conteudo: json(pedidos)}], mensagem);
  estado.pedidos = pedidos;
}

async function atualizarAgora(botao) {
  const nonce = idNovo();
  botao.disabled = true;
  try {
    await gravarPedido((p) => { p.atualizar = nonce; }, "celular: atualizar os números");
    aviso("Pedi números novos ao YouTube. Chegam em 1 a 2 minutos…");
    for (let i = 0; i < 16; i++) {
      await esperar(15000);
      const n = await lerJson(`${base()}/controle/numeros.json`);
      if (n && n.pedido_atendido === nonce) {
        estado.numeros = n;
        estado.respostas = await lerJson(`${base()}/controle/respostas.json`) || {};
        desenharNumeros(); desenharComentarios();
        aviso("Números atualizados agora.");
        return;
      }
    }
    aviso("A nuvem ainda não respondeu. Veja as rodadas da nuvem no Monitor e tente de novo daqui a pouco.", true);
  } catch (e) { aviso(e.message, true); } finally { botao.disabled = false; }
}

async function publicarComentario(pedido, botao) {
  const texto = pedido.texto.trim();
  if (!texto) return aviso("Escreva o texto primeiro.", true);
  if (!confirm(`Publicar com o nome do canal?\n\n"${texto.slice(0, 200)}"`)) return;
  botao.disabled = true;
  const item = {...pedido, texto: texto.slice(0, 1000), id: idNovo(), criado: new Date().toISOString()};
  try {
    await gravarPedido((p) => { p.respostas = [...(p.respostas || []), item]; }, "celular: comentário do canal");
    estado.respondendo = null;
    desenharComentarios();
    aviso("Enviado à nuvem. Aparece no YouTube em 1 a 2 minutos.");
    for (let i = 0; i < 16; i++) {
      await esperar(15000);
      const feitos = await lerJson(`${base()}/controle/respostas.json`) || {};
      if (feitos[item.id]) {
        estado.respostas = feitos;
        estado.numeros = await lerJson(`${base()}/controle/numeros.json`) || estado.numeros;
        desenharComentarios(); desenharNumeros();
        return aviso(feitos[item.id].ok ? "Publicado no YouTube." : "Não deu: " + (feitos[item.id].erro || "erro"), !feitos[item.id].ok);
      }
    }
  } catch (e) { aviso(e.message, true); } finally { botao.disabled = false; }
}

function situacaoPedido(alvo) {
  const pedidos = (estado.pedidos.respostas || []).filter((r) => r.comentario === alvo || r.video === alvo);
  for (const r of pedidos.reverse()) {
    const feito = estado.respostas[r.id];
    if (!feito) return {texto: `enviando: "${r.texto}"`, classe: "etiqueta quando"};
    if (!feito.ok) return {texto: `não saiu: ${feito.erro || "erro"}`, classe: "etiqueta alerta"};
  }
  return null;
}

function caixaDeTexto(chave, rotulo, alvo) {
  const caixa = el("textarea", {rows: "3", maxlength: "1000", placeholder: "Escreva como o canal fala. Sem link."});
  caixa.value = (estado.respondendo && estado.respondendo.chave === chave && estado.respondendo.texto) || "";
  caixa.addEventListener("input", () => {
    estado.respondendo = {...(estado.respondendo && estado.respondendo.chave === chave ? estado.respondendo : {}), chave, texto: caixa.value};
  });
  const botao = el("button", {type: "button", classe: "principal pequeno", texto: rotulo});
  botao.addEventListener("click", () => publicarComentario({...alvo, texto: caixa.value}, botao));
  const prontas = (Array.isArray(estado.perfil.respostas_prontas) && estado.perfil.respostas_prontas.length ?
    estado.perfil.respostas_prontas : RESPOSTAS_PRONTAS).map(String).filter(Boolean).slice(0, 8);
  const chips = alvo.comentario ? el("div", {classe: "prontas"}, ...prontas.map((t) => el("button", {type: "button", classe: "chip", texto: t,
    onclick: () => { caixa.value = t; caixa.dispatchEvent(new Event("input")); caixa.focus(); }}))) : null;
  return el("div", {classe: "responder"}, chips, caixa, botao);
}

const TIPO_COMENTARIO = {pergunta: "pergunta", correcao: "correção", ideia: "ideia de vídeo", critica: "crítica", spam: "spam"};
function desenharComentarios() {
  const n = estado.numeros || {}, lista = $("comentarios-lista"), novo = $("comentario-novo");
  lista.replaceChildren(); novo.replaceChildren();
  $("comentarios-quando").textContent = n.atualizado ? "atualizado " + quandoLegivel(n.atualizado) : "";
  const avisoC = $("comentarios-aviso");
  avisoC.hidden = !n.comentarios_aviso; avisoC.textContent = n.comentarios_aviso || "";
  const todos = n.comentarios || [];
  const esperando = semResposta();
  $("comentarios-contagem").textContent = `${esperando.length} sem resposta`;
  const contador = $("contador-comentarios");
  contador.textContent = esperando.length > 99 ? "99+" : String(esperando.length); contador.hidden = !esperando.length;
  contador.parentElement.setAttribute("aria-label", esperando.length ? `Comentários, ${esperando.length} sem resposta` : "Comentários");
  const mostrar = estado.filtroComentarios === "todos" ? todos :
    todos.filter((c) => !c.do_canal && !c.resposta && textoDe(c));
  for (const c of mostrar) {
    const situacao = situacaoPedido(c.id);
    const aberto = estado.respondendo && estado.respondendo.chave === c.id;
    // o que o Atendente (IA) leu: o tipo do comentário e a resposta que ele sugere; quem publica é o dono
    const ia = (!c.do_canal && (estado.triagem || {})[c.id]) || {}, tipo = TIPO_COMENTARIO[ia.categoria];
    const sugestao = !c.resposta && ["pendente", "conferir"].includes(ia.estado) ? String(ia.rascunho || "").trim() : "";
    const cartao = el("div", {classe: "cartao comentario"},
      el("div", {classe: "suave pequeno", texto: `${c.video_titulo ? c.video_titulo.replace(/ ?#shorts/i, "") : "vídeo"} · ${c.quando ? haQuanto(c.quando) : ""}`}),
      el("div", {classe: "autor", texto: c.do_canal ? "Você (canal)" : c.autor || "alguém"}),
      el("p", {classe: "texto-comentario", texto: c.texto}),
      el("div", {classe: "etiquetas"},
        c.curtidas ? el("span", {classe: "etiqueta", title: "curtidas"}, icone("coracao"), fmt(c.curtidas)) : null,
        tipo && !c.resposta ? el("span", {classe: "etiqueta" + (ia.categoria === "correcao" ? " espera" : ""), texto: tipo}) : null,
        c.resposta ? el("span", {classe: "etiqueta ok", texto: "respondido"}) : null,
        situacao ? el("span", {classe: situacao.classe, texto: situacao.texto}) : null),
      c.resposta ? el("p", {classe: "resposta-canal", texto: "Você: " + c.resposta}) : null);
    if (!c.do_canal && !situacao?.classe.includes("quando")) {
      const abrir = (texto) => { estado.respondendo = {chave: c.id, texto}; desenharComentarios(); };
      if (aberto) cartao.append(caixaDeTexto(c.id, "Publicar resposta", {comentario: c.id}));
      else if (sugestao) cartao.append(
        el("div", {classe: "sugestao"}, el("div", {classe: "rotulo", texto: "O Atendente sugere"}), el("p", {texto: sugestao}),
          ia.estado === "conferir" ? el("p", {classe: "suave pequeno", texto: "É uma correção: confira o fato antes de publicar."}) : null),
        el("div", {classe: "botoes"}, el("button", {type: "button", classe: "discreto", texto: "Usar esta", onclick: () => abrir(sugestao)}),
          el("button", {type: "button", classe: "discreto", texto: "Escrever outra", onclick: () => abrir("")})));
      else cartao.append(el("button", {type: "button", classe: "discreto", texto: c.resposta ? "Responder de novo" : "Responder",
        onclick: () => abrir("")}));
    }
    lista.append(cartao);
  }
  if (!mostrar.length) lista.append(el("p", {classe: "suave", texto: !todos.length ?
    "Nenhum comentário ainda (ou os números ainda não chegaram). Toque em Atualizar agora." :
    "Tudo respondido. Responder na primeira hora ajuda o vídeo a ir mais longe."}));

  // comentário novo num vídeo do canal (a pergunta para puxar conversa; fixar continua no app do YouTube)
  const videos = (n.videos || []).slice(0, 20);
  if (!videos.length) return;
  const escolha = el("select", {"aria-label": "Vídeo"});
  for (const v of videos) escolha.append(el("option", {value: v.id, texto: v.titulo.replace(/ ?#shorts/i, "")}));
  if (estado.respondendo && estado.respondendo.video) escolha.value = estado.respondendo.video;
  escolha.addEventListener("change", () => { estado.respondendo = {chave: "novo", video: escolha.value, texto: ""}; desenharComentarios(); });
  const alvo = escolha.value;
  const situacao = situacaoPedido(alvo);
  // sem o filter, o append escrevia "null" embaixo da lista de vídeos quando não havia pedido em andamento
  novo.append(...[escolha, situacao ? el("span", {classe: situacao.classe, texto: situacao.texto}) : null,
    caixaDeTexto("novo", "Publicar comentário", {video: alvo}),
    el("p", {classe: "suave", texto: "Sai com o nome do canal. Para fixar, abra o comentário no app do YouTube e toque em Fixar."})].filter(Boolean));
}

// ---------- Horários ----------
let rascunho = null;
function desenharHorarios() {
  const p = estado.perfil;
  rascunho = {horarios: horarios(p), dias: diasDoCanal(p), pausar: p.pausar_ate || ""};
  const quando = rascunho.dias.length === 7 ? "todo dia" : rascunho.dias.map((d) => DIAS[d]).join(", ");
  const hs = rascunho.horarios, lista = hs.length > 1 ? hs.slice(0, -1).join(", ") + " e " + hs[hs.length - 1] : hs[0] || "";
  $("horarios-resumo").textContent = `Agora: ${hs.length} por dia, ${lista}, ${quando}`;
  campos();
  const dias = $("dias"); dias.replaceChildren();
  DIAS.forEach((nome, i) => {
    const caixa = el("input", {type: "checkbox", "aria-label": nome}); caixa.checked = rascunho.dias.includes(i);
    caixa.addEventListener("change", () => { rascunho.dias = DIAS.map((_, j) => j).filter((j) => dias.querySelectorAll("input")[j].checked); });
    dias.append(el("label", {classe: "dia"}, caixa, el("span", {texto: nome, "aria-hidden": "true"})));
  });
  $("pausar").value = rascunho.pausar;
}
function campos() {
  // o atalho igual aos horários do rascunho fica aceso
  const atalhos = $("atalhos"); atalhos.replaceChildren();
  for (const [nome, hs] of Object.entries(PRESETS))
    atalhos.append(el("button", {type: "button", classe: "chip" + (hs.join() === [...rascunho.horarios].sort().join() ? " ativo" : ""),
      texto: nome, onclick: () => { rascunho.horarios = [...hs]; campos(); }}));
  const caixa = $("horarios-campos"); caixa.replaceChildren();
  rascunho.horarios.forEach((h, i) => {
    const campo = el("input", {type: "time", value: h, "aria-label": `Horário ${i + 1}`});
    campo.addEventListener("change", () => { rascunho.horarios[i] = campo.value; campos(); });
    caixa.append(el("div", {classe: "horario"}, campo,
      el("button", {type: "button", classe: "tirar", "aria-label": `Tirar ${h}`, title: "Tirar",
        onclick: () => { rascunho.horarios.splice(i, 1); campos(); }}, icone("x"))));
  });
  caixa.hidden = !rascunho.horarios.length;
}
async function salvarHorarios() {
  const hs = [...new Set(rascunho.horarios.filter((h) => /^\d{2}:\d{2}$/.test(h)))].sort().slice(0, 8);
  if (!hs.length) return aviso("Deixe pelo menos um horário.", true);
  if (!rascunho.dias.length) return aviso("Marque pelo menos um dia.", true);
  const p = {...estado.perfil, horarios: hs, dias_postagem: rascunho.dias};
  const pausa = $("pausar").value;
  if (pausa) p.pausar_ate = pausa; else delete p.pausar_ate;
  aviso("Salvando…");
  try {
    await gravar([{caminho: `${base()}/perfil.json`, conteudo: json(p) + "\n"}], "celular: horários");
    estado.perfil = p; desenharHorarios(); desenharFila();
    aviso("Horários salvos. A nuvem passa a seguir em 1 a 2 minutos.");
  } catch (e) { aviso("Não salvou: " + e.message, true); }
}

// ---------- Monitor (controle/monitor.json, gravado pelo PC a cada hora: darkops/monitor.py) ----------
const SINAL = {ok: "ok", rodando: "rodando", espera: "espera", erro: "erro", desligada: "desligado"};
// os horários de postar das últimas 48 h que já passaram (do mais novo para o mais velho), no fuso do canal
function horariosPassados(p) {
  const agora = agoraNoFuso(fuso(p)), dias = diasDoCanal(p);
  const pausa = /^\d{4}-\d{2}-\d{2}$/.test(p.pausar_ate || "") ? p.pausar_ate : "";
  const saida = [];
  for (let n = 0; n < 3; n++) {
    const dia = new Date(Date.parse(agora.slice(0, 10) + "T12:00:00Z") - n * 864e5);
    const iso = dia.toISOString().slice(0, 10);
    if (!dias.includes((dia.getUTCDay() + 6) % 7) || (pausa && iso <= pausa)) continue;
    for (const h of [...horarios(p)].reverse()) if (`${iso} ${h}` <= agora) saida.push(`${iso} ${h}`);
  }
  return saida;
}
function horasDesde(momento) {
  const ms = (s) => Date.parse(s.replace(" ", "T") + ":00Z");
  return (ms(agoraNoFuso(fuso(estado.perfil))) - ms(momento)) / 36e5;
}
function saudePostagem() {
  const slots = estado.slots || {}, ultimo = horariosPassados(estado.perfil)[0];
  const temAprovado = estado.fila.some((i) => i.dados.aprovado === true);
  const postados = Object.keys(slots).filter((k) => slots[k] && slots[k].slug).sort();
  const ultimoPost = postados[postados.length - 1];
  const cru = ultimoPost ? (estado.titulos[slots[ultimoPost].slug] || slots[ultimoPost].slug.replace(/-/g, " ")) : "";
  const nome = cru.charAt(0).toUpperCase() + cru.slice(1);
  const detalhe = ultimoPost ? `Último post: ${quandoLegivel(ultimoPost)} · ${nome}` : "Nenhum post anotado ainda.";
  if (estado.perfil.pausar_ate && estado.perfil.pausar_ate >= agoraNoFuso(fuso(estado.perfil)).slice(0, 10))
    return {sinal: "espera", frase: `Pausada até ${estado.perfil.pausar_ate.split("-").reverse().join("/")}.`, detalhe};
  if (!ultimo || slots[ultimo]) return {sinal: "ok", frase: "Postando nos horários certos.", detalhe};
  if (!temAprovado) return {sinal: "erro", frase: `O post de ${quandoLegivel(ultimo)} não saiu: não há vídeo aprovado na fila.`, detalhe};
  if (horasDesde(ultimo) < JANELA_SLOT_H)
    return {sinal: "rodando", frase: `O post de ${quandoLegivel(ultimo)} está saindo (a nuvem tem até ${JANELA_SLOT_H} h).`, detalhe};
  return {sinal: "erro", frase: `O post de ${quandoLegivel(ultimo)} não saiu. Veja as rodadas da nuvem abaixo.`, detalhe};
}
function linhaSaude(titulo, s, extra) {
  return el("div", {classe: "cartao saude saude-" + (SINAL[s.sinal] || "espera")},
    el("span", {classe: "ponto " + (SINAL[s.sinal] || "espera"), "aria-hidden": "true"}),
    el("div", {classe: "item"},
      el("div", {classe: "rotulo", texto: titulo}),
      el("div", {classe: "titulo-item", texto: semPonto(s.frase)}),
      s.detalhe ? el("div", {classe: "suave", texto: s.detalhe}) : null, extra || null));
}
function saudeDoMonitor() {
  const m = estado.monitor;
  const itens = [];
  if (!m) {
    itens.push({titulo: "PC", s: {sinal: "erro", frase: "O PC ainda não mandou o monitor.",
      detalhe: "Ele manda a cada hora quando está ligado com a versão nova do app."}});
  } else {
    const horas = (Date.now() - Date.parse(m.atualizado)) / 36e5;
    const nuvem = !!(m.pc || {}).nuvem;  // tudo na nuvem (producao.yml): o PC desligado não é erro
    const parado = horas > (nuvem ? 26 : (m.pc.parado_h || 2));
    if (nuvem) itens.push({titulo: "Nuvem", s: parado ?
      {sinal: "erro", frase: `Sem rodada da nuvem ${haQuanto(m.atualizado)}.`,
        detalhe: "Veja o workflow producao no GitHub (a chave do Claude pode ter vencido)."} :
      {sinal: "ok", frase: "Tudo roda na nuvem. O PC pode ficar desligado.",
        detalhe: `Última rodada ${haQuanto(m.atualizado)} · app ${m.app}`}});
    else itens.push({titulo: "PC", s: parado ?
      {sinal: "erro", frase: `Sem notícia do PC ${haQuanto(m.atualizado)}.`,
        detalhe: "Com o PC desligado a IA não cria vídeos (a postagem continua pela nuvem)."} :
      {sinal: m.pc.n8n ? "ok" : "erro", frase: m.pc.n8n ? "Ligado e com o n8n de pé." : "Ligado, mas o n8n está parado.",
        detalhe: `Visto ${haQuanto(m.atualizado)} · app ${m.app}`}});
    const pr = m.producao || {};
    const extra = pr.ligada ? `${pr.por_dia} por dia · ${pr.esperando} esperando aprovação (para em ${pr.espera_max})` : "";
    itens.push({titulo: "Vídeos automáticos", s: {sinal: parado && pr.ligada ? "erro" : pr.sinal, frase: pr.frase,
      detalhe: [pr.andamento, extra].filter(Boolean).join(" · ")}});
    const me = m.melhoria || {};
    if (me.ligada) {
      const atrasada = me.proxima && me.proxima < agoraNoFuso(fuso(estado.perfil)).slice(0, 10);
      const data = (iso) => iso ? iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/") : "—";
      itens.push({titulo: "Melhoria do prompt", s: {sinal: atrasada ? "espera" : "ok",
        frase: me.ultima ? `A IA revisou o jeito de criar em ${data(me.ultima)}.` : "Ainda não rodou.",
        detalhe: `A cada ${me.a_cada_dias} dias · próxima ${data(me.proxima)}` +
          (atrasada ? (nuvem ? " (roda na próxima rodada da nuvem)" : " (roda quando o PC ligar)") : "")}});
    }
  }
  itens.push({titulo: "Postagem na nuvem", s: saudePostagem()});
  return itens;
}
// ---------- equipe de IA (cada especialista com o que faz, o sinal, o que fez e quando roda de novo) ----------
const ICONE_AGENTE = {pc: "pc", olheiro: "tendencia", roteirista: "lapis", editor: "texto", revisor: "olho", analista: "grafico",
  aprendizado: "alvo", comentarios: "balao", publicador: "enviar", episodios: "filme", gerente: "relatorio", diretor: "maleta"};
function equipeDoMonitor() {
  const m = estado.monitor, saude = saudeDoMonitor();
  const naNuvem = !!(m && (m.pc || {}).nuvem);
  const pc = naNuvem ? {id: "pc", nome: "Nuvem (GitHub Actions)", curto: "Nuvem", ia: "", s: saude[0].s,
    papel: "Onde a equipe trabalha. Vídeos do dia, pedidos, revisor, olheiro, analista e comentários rodam na nuvem; o PC pode ficar desligado."} :
    {id: "pc", nome: "PC e n8n", curto: "PC", papel: "Onde a equipe trabalha. Com ele desligado, só a postagem continua.",
      ia: "", s: saude[0].s};
  if (!m || !Array.isArray(m.equipe))  // PC com versão antiga: as partes de antes
    return [pc, ...saude.slice(1).map((i) => ({id: i.titulo, nome: i.titulo, curto: i.titulo, papel: "", ia: "", s: i.s}))];
  const parado = saude[0].s.sinal === "erro" && m;
  const agentes = m.equipe.map((a) => {
    let s = {sinal: a.sinal, frase: a.frase};
    let extra = {};
    if (a.id === "publicador") {  // a postagem é vista pelos horários da própria nuvem, não pelo que o PC sabia
      const p = saudePostagem(), prox = proximos(estado.perfil, 1, estado.slots || {})[0];
      s = {sinal: p.sinal, frase: p.frase};
      extra = {feito: p.detalhe.replace(/^Último post: /, "Postou "), ultimo: "", proximo: prox ? quandoLegivel(prox) : ""};
    } else if (a.id === "episodios") {  // feitos no servidor do GitHub: a situação vem da própria nuvem
      const sit = (estado.episodios && estado.episodios.situacao) || null;
      if (sit) {
        s = {sinal: sit.sinal, frase: sit.frase};
        extra = {feito: sit.feito || "", ultimo: sit.ultimo_em ? quandoLegivel(sit.ultimo_em.slice(0, 16).replace("T", " ")) : "",
          proximo: sit.proxima_em ? quandoLegivel(sit.proxima_em) : ""};
      }
      const cheia = ((m.limite || {}).janelas || []).find((j) => j.uso >= 75);
      if (cheia && s.sinal === "ok" && !(sit && sit.semana >= sit.por_semana))
        s = {sinal: "espera", frase: `Esperando o plano do Claude ficar abaixo de 75% (${cheia.nome.toLowerCase()} renova ${cheia.renova}).`};
    } else if (parado && ["roteirista", "olheiro", "comentarios"].includes(a.id) && a.sinal !== "desligada") {
      s = {sinal: "espera", frase: "Parado até o PC ligar. " + a.frase};
    }
    return {...a, ...extra, s};
  });
  return [pc, ...agentes];
}
const NOME_SINAL = {ok: "tudo certo", espera: "esperando algo", erro: "precisa de você", rodando: "trabalhando agora", desligado: "desligado"};
const notaDoCarlos = (id) => (((estado.diretor || {}).ultima || {}).notas || {})[id];
const iconeDoAgente = (a) => icone(a.curto === "Nuvem" ? "nuvem" : ICONE_AGENTE[a.id] || "certo");
function linhaAgente(a) {  // na lista: o que ele está fazendo e a nota; o resto fica na página dele
  const sinal = SINAL[a.s.sinal] || "espera", nota = notaDoCarlos(a.id), ordens = ordensDoDono(a.id).length;
  return el("button", {type: "button", classe: "cartao linha-agente saude-" + sinal, onclick: () => abrirAgente(a.id)},
    el("span", {classe: "agente-icone"}, iconeDoAgente(a), el("span", {classe: "ponto " + sinal, role: "img", "aria-label": NOME_SINAL[sinal] || ""})),
    el("span", {classe: "item"}, el("span", {classe: "titulo-item", texto: a.nome}),
      el("span", {classe: "agente-frase", texto: semPonto(a.s.frase || "")}),
      ordens ? el("span", {classe: "agente-ordens", texto: ordens === 1 ? "1 ordem sua valendo" : `${ordens} ordens suas valendo`}) : null),
    nota != null ? el("span", {classe: "agente-nota" + (nota < 5 ? " baixa" : ""), "aria-label": `nota ${nota} de 10`, texto: String(nota)}) : null,
    icone("direita"));
}
function fichaAgente(a) {  // no topo da página do agente
  const sinal = SINAL[a.s.sinal] || "espera", nota = notaDoCarlos(a.id);
  const linha = (rotulo, ...valor) => [el("dt", {texto: rotulo}), el("dd", {}, ...valor)];
  const dia = (iso) => iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
  return el("div", {classe: "cartao ficha"},
    a.papel ? el("p", {classe: "ficha-papel", texto: a.papel}) : null,
    a.id === "diretor" ? null : el("dl", {},
      ...linha("Agora", el("span", {classe: "ponto " + sinal, role: "img", "aria-label": NOME_SINAL[sinal] || ""}), el("b", {texto: semPonto(a.s.frase || "")})),
      ...(a.feito || a.ultimo ? linha("Por último", [semPonto(a.feito || ""), a.ultimo].filter(Boolean).join(" · ")) : []),
      ...(a.proximo ? linha("Próxima vez", a.proximo) : []),
      ...(nota != null ? linha("Nota", `${nota}/10, do Carlos`) : []),
      ...(a.ordem ? linha("Ordem do Carlos", a.ordem) : []),
      ...ordensDoDono(a.id).flatMap((o) => linha("Sua ordem", o.texto + (o.ate ? ` (até ${dia(o.ate)})` : ""), botaoCancelarOrdem(o))),
      ...(a.relatorio ? linha("Aprendeu com", a.relatorio.replace(/^Recebeu o /, "")) : [])),
    a.id === "diretor" && a.proximo ? el("p", {classe: "agente-detalhe", texto: "Próxima cobrança: " + a.proximo}) : null,
    a.detalhe && a.id !== "diretor" ? el("p", {classe: "agente-detalhe", texto: a.detalhe}) : null,
    temCarlos() && !["diretor", "pc"].includes(a.id) ? el("button", {type: "button", classe: "discreto",
      onclick: () => abrirConversa(`Sobre o ${a.curto || a.nome}: `)}, icone("balao"), "Cobrar pelo Carlos") : null);
}
function botaoCancelarOrdem(o) {
  const indo = conversa.desfazendo.has(o.id);
  return el("button", {type: "button", classe: "feito-volta", texto: indo ? "Cancelando…" : "Cancelar a ordem", ...(indo ? {disabled: ""} : {}),
    onclick: () => { if (confirm("Cancelar esta ordem?")) desfazerNaConversa(o.id).then(() => desenharAgente()); desenharAgente(); }});
}
// ---------- página de cada agente (dentro da aba Agentes) ----------
const PAGINA_AGENTE = {revisor: "pagina-revisor", editor: "pagina-editor", roteirista: "pagina-roteirista", analista: "pagina-analista",
  olheiro: "pagina-olheiro", comentarios: "pagina-comentarios", publicador: "pagina-publicador",
  episodios: "pagina-episodios", gerente: "pagina-gerente", diretor: "pagina-diretor"};
function abrirAgente(id) {
  estado.agente = id; estado.aba = "monitor";
  mostrar("tela-agente");
  for (const b of $("abas").querySelectorAll("button")) b.classList.toggle("ativa", b.dataset.aba === "monitor");
  if (location.hash !== "#agente-" + id) history.pushState({agente: id}, "", "#agente-" + id);
  desenharAgente();
  window.scrollTo(0, 0);
}
function voltarAgentes() {
  if (location.hash.startsWith("#agente-")) history.back(); else abrirAba("monitor");
}
function desenharAgente() {
  const a = equipeDoMonitor().find((i) => i.id === estado.agente);
  if (!a) return abrirAba("monitor");
  $("agente-nome").textContent = a.nome;
  $("agente-ia").textContent = !a.ia ? "" : a.ia === "sem IA" ? "Trabalha sem IA" : "Usa a " + (a.ia.startsWith("IA ") ? a.ia : "IA " + a.ia);
  $("agente-cartao").replaceChildren(fichaAgente(a));
  for (const [id, pagina] of Object.entries(PAGINA_AGENTE)) $(pagina).hidden = id !== a.id;
  if (a.id === "revisor") desenharRevisor();
  if (a.id === "editor") desenharEditor();
  if (a.id === "analista") desenharAnalista();
  if (a.id === "publicador") { desenharLinks(); desenharDespertador(); }
  if (a.id === "episodios") desenharEpisodios();
  if (a.id === "gerente") desenharGerente();
  if (a.id === "diretor") desenharDiretor();
}
// Diretor Carlos (diretor.py): a nota, as cobranças (com quantas vezes já cobrou), as ordens e as anteriores
const NOME_AGENTE = {empresa: "A empresa", roteirista: "Roteirista e animador", editor: "Editor de roteiro", olheiro: "Olheiro de tendências",
  revisor: "Revisor visual", analista: "Analista de números", comentarios: "Atendente de comentários",
  publicador: "Publicador", aprendizado: "Treinador do canal", episodios: "Episódios na nuvem", gerente: "Gerente do canal", dono: "Você (dono)"};
const NIVEL_COBRANCA = {grave: ["GRAVE", "erro"], media: ["MÉDIA", "espera"], leve: ["LEVE", "espera"]};
const vezesCobranca = (v) => v >= 5 ? `${v}ª cobrança. Isso já virou hábito, e hábito ruim.` :
  v >= 3 ? `${v}ª cobrança. Já falei ${v - 1} vezes.` : v === 2 ? "2ª cobrança." : "";
function desenharDiretor() {
  $("diretor-conversar").textContent = conversaNova() ? "Ver a resposta do Carlos" : "Falar com o Carlos";
  const minhas = ordensDoDono();
  $("diretor-ordens-bloco").hidden = !minhas.length;
  $("diretor-ordens").replaceChildren(...minhas.map((o) => el("div", {classe: "cartao rodada"}, el("span", {classe: "agente-icone"}, icone(ICONE_AGENTE[o.agente] || "certo")),
    el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: NOME_AGENTE[o.agente] || o.agente}), el("div", {classe: "suave", texto: o.texto}), botaoCancelarOrdem(o)))));
  const d = estado.diretor || {}, ed = d.ultima || {};
  const cobrancas = ed.cobrancas || [];
  $("diretor-nota").replaceChildren(
    el("div", {classe: "hero-stat"}, el("b", {texto: ed.chave ? `${ed.nota}/10` : "—"}),
      el("span", {texto: ed.chave ? `nota de ${ed.quando_legivel}` : "nota"})),
    el("div", {classe: "hero-stat"}, el("b", {texto: ed.chave ? String(cobrancas.length) : "—"}), el("span", {texto: "cobranças"})),
    el("div", {classe: "hero-stat"}, el("b", {texto: ed.chave ? String(cobrancas.filter((c) => c.vezes > 1).length) : "—"}),
      el("span", {texto: "repetidas"})));
  $("diretor-abertura").textContent = ed.chave ? ed.abertura || "" : "A primeira cobrança sai às 10h ou às 22h.";
  const email = ed.email || null, caixa = $("diretor-email");
  caixa.hidden = !email;
  if (email) caixa.replaceChildren(el("span", {classe: "ponto " + (SINAL_EMAIL[email.situacao] || "espera"), "aria-hidden": "true"}),
    el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: "E-mail"}), el("div", {classe: "suave", texto: semPonto(email.texto || "")})));
  const lista = $("diretor-cobrancas"); lista.replaceChildren();
  for (const c of cobrancas) {
    const [nivel, ponto] = NIVEL_COBRANCA[c.nivel] || NIVEL_COBRANCA.leve;
    lista.append(linhaRel(`${nivel} · ${NOME_AGENTE[c.agente] || c.agente}`, [c.texto, vezesCobranca(c.vezes || 1)].filter(Boolean).join(" "), ponto));
  }
  for (const r of ed.resolvidas || []) lista.append(linhaRel("Resolvido", r.texto, "ok"));
  if (ed.chave && !lista.childElementCount) lista.append(linhaRel("Nenhuma meta furada", "Não se acostume: a meta subiu.", "ok"));
  const notas = $("diretor-notas"); notas.replaceChildren();
  for (const [a, n] of Object.entries(ed.notas || {})) notas.append(linhaRel(`${NOME_AGENTE[a] || a}: ${n}/10`, ((ed.ordens || {})[a] || []).join(" ")));
  const anteriores = $("diretor-edicoes"); anteriores.replaceChildren();
  for (const e of (d.edicoes || []).slice(-10).reverse())
    anteriores.append(linhaRel(`${e.chave.slice(8, 10)}/${e.chave.slice(5, 7)} às ${e.chave.slice(11, 13)}h · nota ${e.nota}/10`,
      `${e.cobrancas} cobranças${e.repetidas ? `, ${e.repetidas} repetidas` : ""}${e.email === "ok" ? " · e-mail mandado" : ""}`));
  if (!anteriores.childElementCount) anteriores.append(el("p", {classe: "suave", texto: "Ainda sem cobranças anteriores."}));
  $("diretor-proxima").textContent = ed.proxima_legivel ? `Próxima cobrança: ${ed.proxima_legivel}.` : "";
}
// relatório do Gerente (relatorio.py): o do dia, a semana e os dias anteriores, lidos da nuvem
const SINAL_EMAIL = {ok: "ok", erro: "erro", desligado: "espera", nao_mandado: "espera", diretor: "ok"};
function linhaRel(titulo, sub, ponto) {
  return el("div", {classe: "cartao rodada"}, ponto ? el("span", {classe: "ponto " + ponto, "aria-hidden": "true"}) : null,
    el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: titulo}), sub ? el("div", {classe: "suave", texto: sub}) : null));
}
const milhar = (n) => Number(n || 0).toLocaleString("pt-BR");
function linhaPost(p) {
  const extra = [p.views != null ? `${milhar(p.views)} visualizações` : "", p.duracao ? `${p.duracao} s` : "", p.quem || ""].filter(Boolean);
  return linhaRel(`${p.hora} · ${p.titulo}`, extra.join(" · "));
}
async function desenharGerente() {
  if (estado.relatorioDe !== estado.canal) {
    const [r, s] = await Promise.all([lerJson(`${base()}/controle/relatorio.json`).catch(() => null),
      lerJson(`${base()}/controle/relatorio-semana.json`).catch(() => null)]);
    estado.relatorio = r; estado.semanas = (s && s.semanas) || []; estado.relatorioDe = estado.canal;
  }
  estado.semanaVista = 0;
  const r = estado.relatorio || {};
  const email = r.email || null, caixa = $("gerente-email");
  caixa.hidden = !email;
  if (email) caixa.replaceChildren(el("span", {classe: "ponto " + (SINAL_EMAIL[email.situacao] || "espera"), "aria-hidden": "true"}),
    el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: "E-mail"}), el("div", {classe: "suave", texto: semPonto(email.texto || "")})));
  $("gerente-dia").textContent = r.dia_legivel || "";
  const n = r.numeros || {}, f = r.fila || {};
  const mais = (v) => v == null ? "" : (v > 0 ? "+" : "") + milhar(v);
  $("gerente-numeros").replaceChildren(
    el("div", {classe: "hero-stat"}, el("b", {texto: n.visualizacoes ? milhar(n.visualizacoes) : "—"}),
      el("span", {texto: n.visualizacoes_mais != null ? `visualizações (${mais(n.visualizacoes_mais)})` : "visualizações"})),
    el("div", {classe: "hero-stat"}, el("b", {texto: n.inscritos != null ? milhar(n.inscritos) : "—"}),
      el("span", {texto: n.inscritos_mais != null ? `inscritos (${mais(n.inscritos_mais)})` : "inscritos"})),
    el("div", {classe: "hero-stat"}, el("b", {texto: f.aprovados != null ? String(f.aprovados) : "—"}),
      el("span", {texto: f.dias != null ? `na fila, ${String(f.dias).replace(".", ",")} dias` : "na fila"})));
  const afazeres = $("gerente-afazeres"); afazeres.replaceChildren();
  for (const a of r.afazeres || []) afazeres.append(linhaRel(a.texto, (a.itens || []).slice(0, 3).join(" · "), "espera"));
  if (r.dia && !(r.afazeres || []).length) afazeres.append(linhaRel("Nada esperando por você", "", "ok"));
  const licoes = $("gerente-licoes"); licoes.replaceChildren();  // o que o relatório mandou para os agentes
  for (const l of r.licoes || []) licoes.append(linhaRel(l, ""));
  $("gerente-licoes-bloco").hidden = !licoes.childElementCount;
  const postados = $("gerente-postados"); postados.replaceChildren();
  for (const p of r.postados || []) postados.append(linhaPost(p));
  if (!postados.childElementCount) postados.append(el("p", {classe: "suave", texto: r.dia ? "Nada postado neste dia." : "O primeiro relatório sai às 9h."}));
  desenharSemana();
  const dias = $("gerente-dias"); dias.replaceChildren();
  for (const h of r.historico || []) {
    const canal = h.views != null ? `${milhar(h.views)} visualizações no canal` : "o YouTube ainda não deu o número do dia";
    const posts = (h.postados || []).map((p) => `${p.hora} ${p.titulo}${p.views != null ? ` (${milhar(p.views)})` : ""}`).join(" · ");
    dias.append(linhaRel(h.dia_legivel, [canal, posts].filter(Boolean).join(" · ")));
  }
  if (!dias.childElementCount) dias.append(el("p", {classe: "suave", texto: "Ainda sem dias anteriores."}));
}
function desenharSemana() {
  const s = (estado.semanas || [])[estado.semanaVista || 0];
  const caixa = $("gerente-semana"); caixa.replaceChildren();
  $("gerente-semana-periodo").textContent = s ? s.periodo + (s.parcial ? " (parcial)" : "") : "";
  $("botao-semana-anterior").hidden = (estado.semanaVista || 0) + 1 >= (estado.semanas || []).length;
  if (!s) { caixa.append(el("p", {classe: "suave", texto: "O relatório da semana sai na segunda."})); return; }
  if (s.dias_com_numero) caixa.append(linhaRel(`${milhar(s.views)} visualizações no canal`,
    [s.views_antes != null ? `semana anterior: ${milhar(s.views_antes)}` : "", `${s.inscritos > 0 ? "+" : ""}${s.inscritos || 0} inscritos`,
      s.dias_com_numero < s.dias_total ? `o YouTube ainda não deu ${s.dias_total - s.dias_com_numero} dos ${s.dias_total} dias` : ""].filter(Boolean).join(" · ")));
  for (const x of s.faixas || []) caixa.append(linhaRel(`Vídeos ${x.faixa}: ${x.n}`, `${milhar(x.mediana)} visualizações cada (mediana)`));
  for (const l of s.licoes || []) caixa.append(linhaRel(l, ""));
  if ((s.melhores || []).length) caixa.append(linhaRel("Melhores", s.melhores.map((p) => `${p.titulo} (${milhar(p.views)})`).join(" · ")));
  if ((s.piores || []).length) caixa.append(linhaRel("Mais fracos", s.piores.map((p) => `${p.titulo} (${milhar(p.views)})`).join(" · ")));
}
// episódios longos feitos na nuvem (episodio_nuvem.py): o que saiu e as rodadas do workflow
async function desenharEpisodios() {
  const feitos = $("episodios-feitos"); feitos.replaceChildren();
  const lista = ((estado.episodios && estado.episodios.feitos) || []).slice(-8).reverse();
  for (const f of lista) {
    const naFila = estado.fila.find((i) => i.nome === f.arquivo);
    const d = naFila ? naFila.dados : null;
    const slug = f.arquivo.replace(/^nuvem-|\.json$/g, ""), postado = estado.titulos[slug];
    const situacao = !d ? (postado ? "postado" : "já saiu da fila") : !d.aprovado ? "esperando a sua aprovação" :
      agendado(d) ? "aprovado, sai " + quandoLegivel(agendado(d)) : "aprovado";
    feitos.append(el("div", {classe: "cartao rodada"},
      el("span", {classe: "ponto " + (d && !d.aprovado ? "espera" : "ok"), "aria-hidden": "true"}),
      el("div", {classe: "item"},
        el("div", {classe: "titulo-item", texto: d ? tituloDe(d) : postado || slug.replace(/-/g, " ")}),
        el("div", {classe: "suave", texto: `${situacao} · feito ${quandoLegivel(f.quando.slice(0, 16).replace("T", " "))}`}))));
  }
  if (!lista.length) feitos.append(el("p", {classe: "suave", texto: "Nenhum episódio feito na nuvem ainda."}));
  const rodadas = $("episodios-rodadas"); rodadas.replaceChildren();
  try {
    const r = await gh("GET", `/repos/${estado.repo}/actions/workflows/episodio.yml/runs?per_page=6`);
    for (const run of (r && r.workflow_runs) || []) {
      const ok = run.conclusion === "success", rodando = run.status !== "completed";
      const quando = new Date(run.created_at).toLocaleString("pt-BR", {dateStyle: "short", timeStyle: "short"});
      rodadas.append(el("div", {classe: "cartao rodada"},
        el("span", {classe: "ponto " + (rodando ? "rodando" : ok ? "ok" : "erro"), "aria-hidden": "true"}),
        el("div", {classe: "item"},
          el("div", {classe: "titulo-item", texto: run.event === "schedule" ? "Rodada da agenda" : "Rodada chamada à mão"}),
          el("div", {classe: rodando ? "suave" : ok ? "ok-texto" : "erro", texto: `${rodando ? "rodando agora" : ok ? "deu certo" : "falhou"} · ${quando}`}))));
    }
    if (!rodadas.childElementCount) rodadas.append(el("p", {classe: "suave", texto: "Nenhuma rodada ainda."}));
  } catch { rodadas.append(el("p", {classe: "suave", texto: "Para ver as rodadas, a chave precisa de Actions: Read-only."})); }
}
// o despertador do cron-job.org segue os horários de postar (celular.py despertador, a cada mudança de horário)
async function desenharDespertador() {
  const caixa = $("despertador");
  if (estado.despertador === undefined) {
    try { estado.despertador = await lerJson("controle/despertador.json"); } catch { estado.despertador = null; }
  }
  const d = estado.despertador;
  caixa.hidden = !d;
  if (!d) return;
  caixa.replaceChildren(el("span", {classe: "ponto " + ({ok: "ok", erro: "erro"}[d.situacao] || "espera"), "aria-hidden": "true"}),
    el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: "Despertador da nuvem"}),
      el("div", {classe: "suave", texto: semPonto(d.texto || "")})));
}
// "Revisar os que faltam": o celular grava o pedido em controle/revisar.json; o PC revisa na rotina de produção
function desenharFaltam() {
  const rv = (estado.monitor && estado.monitor.revisar) || null;
  const caixa = $("revisor-faltam");
  caixa.hidden = !rv;
  if (!rv) return;
  const faltam = rv.faltam || [], ped = rv.pedido || {}, meu = estado.revisarPedido || "";
  $("revisor-faltam-contagem").textContent = faltam.length ? `${faltam.length} na fila` : "";
  const lista = $("revisor-faltam-lista"); lista.replaceChildren();
  for (const v of faltam.slice(0, 6))
    lista.append(el("div", {classe: "cartao rodada"}, el("span", {classe: "ponto espera", "aria-hidden": "true"}),
      el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: v.titulo}))));
  if (faltam.length > 6) lista.append(el("p", {classe: "suave", texto: `E mais ${faltam.length - 6}.`}));
  const esperando = meu && meu !== ped.atendido && meu !== ped.id;
  const situacao = ped.situacao === "revisando" ? semPonto(ped.texto || "Revisando os vídeos que faltam") + ". O resultado aparece aqui quando terminar." :
    esperando ? (ped.id === meu && ped.texto ? semPonto(ped.texto) + "." : naNuvem() ? "Pedido enviado. A nuvem começa em alguns minutos." :
      "Pedido enviado. O PC revisa na próxima volta (até 15 min, com o PC ligado).") :
    !faltam.length ? "Todos os vídeos prontos da fila já foram revisados." :
    ped.texto ? `Último pedido: ${semPonto(ped.texto)}.` : "A IA assiste a 12 quadros de cada vídeo, até 12 por vez. Os próximos a ir ao ar ele revisa sozinho, 4 por dia.";
  $("revisor-faltam-situacao").textContent = situacao;
  $("botao-revisar-faltam").hidden = !faltam.length || ped.situacao === "revisando" || esperando;
}
async function pedirRevisao() {
  const n = ((estado.monitor && estado.monitor.revisar && estado.monitor.revisar.faltam) || []).length;
  if (!n || !confirm(`Pedir ao revisor visual para revisar ${Math.min(n, 12)} ${n === 1 ? "vídeo" : "vídeos"}? Usa o plano do Claude.`)) return;
  const id = "r-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") + "-" + Math.random().toString(36).slice(2, 6);
  try {
    await gravar([{caminho: `${base()}/controle/revisar.json`, conteudo: json({id, quando: new Date().toISOString()})}],
      "celular: revisar os vídeos que faltam");
    estado.revisarPedido = id;
    aviso(naNuvem() ? "Pedido enviado. A nuvem começa em alguns minutos." : "Pedido enviado. O PC revisa na próxima volta.");
  } catch (e) { aviso("Não deu para enviar o pedido: " + (e.message || e), true); }
  desenharFaltam();
}
// o link do vídeo avaliado: YouTube se já saiu; senão, o arquivo na nuvem (abre com o GitHub logado no navegador)
function linkDoVideo(r) {
  const link = String(r.link || "");
  if (!/^https:\/\/(youtu\.be|github\.com)\//.test(link)) return null;
  return el("a", {classe: "discreto botao-link link-video", href: link, target: "_blank", rel: "noopener noreferrer"},
    icone(r.link_tipo === "youtube" ? "olho" : "nuvem"), r.link_tipo === "youtube" ? "Ver no YouTube" : "Ver o vídeo avaliado");
}
function desenharRevisor() {
  desenharFaltam();
  const revs = (estado.monitor && estado.monitor.revisoes) || [];
  const semana = revs.filter((r) => r.quando && Date.now() - Date.parse(r.quando.replace(" ", "T")) < 7 * 864e5);
  const media = semana.length ? semana.reduce((s, r) => s + r.nota, 0) / semana.length : 0;
  const baixas = revs.filter((r) => r.nota < 7).length;
  $("revisor-resumo").replaceChildren(
    el("div", {classe: "hero-stat"}, el("b", {texto: semana.length ? media.toFixed(1).replace(".", ",") : "—"}), el("span", {texto: "nota média na semana"})),
    el("div", {classe: "hero-stat"}, el("b", {texto: String(semana.length)}), el("span", {texto: "revisados na semana"})),
    el("div", {classe: "hero-stat"}, el("b", {texto: String(baixas)}), el("span", {texto: "abaixo de 7"})));
  $("revisor-contagem").textContent = revs.length ? `${revs.length} mais recentes` : "";
  const lista = $("revisor-lista"); lista.replaceChildren();
  for (const r of revs) {
    const naFila = estado.fila.find((i) => (i.dados.slug || i.nome.replace(/^\d+-|\.json$/g, "")) === r.slug);
    const yt = (estado.publicados || {})[r.slug] && estado.publicados[r.slug].youtube;
    const capa = yt ? capaDoYoutube(yt) : capaDaFila(r.slug);
    const situacao = yt ? ["ok", "postado"] : naFila ? (naFila.dados.aprovado === true ? ["quando", "na fila"] :
      ["espera", "esperando aprovação"]) : null;
    lista.append(el("div", {classe: "cartao item revisao" + (r.nota < 6 ? " com-erro" : "")},
      el("div", {classe: "linha-item"},
        el("div", {classe: "item"}, el("div", {classe: "titulo-item", texto: r.titulo}),
          el("div", {classe: "suave", texto: "revisado " + quandoLegivel(r.quando)})),
        capa),
      el("div", {classe: "etiquetas"},
        el("span", {classe: "etiqueta nota-revisao " + (r.nota >= 7 ? "ok" : "alerta"), texto: `nota ${String(r.nota).replace(".", ",")}/10`}),
        situacao ? el("span", {classe: "etiqueta " + situacao[0], texto: situacao[1]}) : null,
        r.formato === "longo" ? el("span", {classe: "etiqueta quando", texto: "episódio longo"}) : null),
      linkDoVideo(r),
      r.conserto ? el("div", {classe: "suave", texto: r.conserto}) : null,
      ...(r.pontos || []).map((p) => el("div", {classe: "ponto-revisao" + (p.nivel === "erro" ? " erro" : ""), texto: p.texto})),
      r.mais ? el("div", {classe: "suave", texto: `e mais ${r.mais} ${r.mais === 1 ? "ponto" : "pontos"} menores`}) : null,
      naFila && naFila.dados.aprovado !== true ? el("div", {classe: "acoes"},
        el("button", {type: "button", classe: "aprovar desligado", texto: "Aprovar",
          onclick: () => mudarAprovacao(naFila, true).then(() => desenharRevisor())})) : null));
  }
  if (!revs.length) lista.append(el("p", {classe: "suave", texto: estado.monitor && !estado.monitor.revisoes ?
    "Atualize o app do PC para ver as revisões aqui." : "O revisor ainda não assistiu a nenhum vídeo."}));
}
// editor de roteiro (editor.py): a nota de cada leitura, o que quem nunca viu o canal entendeu e o que mudou
const notaBr = (n) => String(n).replace(".", ",");
function desenharEditor() {
  const lidos = (estado.monitor && estado.monitor.editados) || [];
  $("editor-contagem").textContent = lidos.length ? `${lidos.length} mais recentes` : "";
  const lista = $("editor-lista"); lista.replaceChildren();
  for (const r of lidos) {
    const naFila = estado.fila.find((i) => i.nome === r.arquivo);
    lista.append(el("div", {classe: "cartao item revisao" + (r.nota < 6 ? " com-erro" : "")},
      el("div", {classe: "titulo-item", texto: r.titulo}),
      el("div", {classe: "suave", texto: "lido " + quandoLegivel(r.quando)}),
      el("div", {classe: "etiquetas"},
        el("span", {classe: "etiqueta nota-revisao " + (r.nota >= 6.5 ? "ok" : "alerta"),
          texto: `nota ${notaBr(r.nota)}` + (r.reescrito ? ` (era ${notaBr(r.antes)})` : "")}),
        r.reescrito ? el("span", {classe: "etiqueta", texto: "reescrito"}) : null,
        naFila ? el("span", {classe: "etiqueta " + (naFila.dados.aprovado === true ? "quando" : "espera"),
          texto: naFila.dados.aprovado === true ? "na fila" : "esperando aprovação"}) : null),
      r.entendeu ? el("div", {classe: "ponto-revisao"}, el("b", {texto: "Entendeu: "}), r.entendeu) : null,
      r.mudou ? el("div", {classe: "ponto-revisao"}, el("b", {texto: "Mudou: "}), r.mudou) : null,
      ...(r.reescrito ? [] : (r.problemas || []).map((p) => el("div", {classe: "ponto-revisao", texto: p}))),
      r.falas_antes ? el("details", {}, el("summary", {texto: "Como eram as falas"}), el("p", {classe: "suave", texto: r.falas_antes})) : null));
  }
  if (!lidos.length) lista.append(el("p", {classe: "suave", texto: "O editor ainda não leu nenhum roteiro. Ele entra em cada vídeo novo da IA."}));
}
function desenharAnalista() {
  const me = (estado.monitor && estado.monitor.melhoria) || {};
  textoSimples($("monitor-aprendeu-texto"), me.aprendeu || "A primeira análise sai às 22h.");
  const lista = $("analista-historico"); lista.replaceChildren();
  for (const h of me.historico || [])
    lista.append(el("div", {classe: "cartao rodada"},
      el("span", {classe: "ponto ok", "aria-hidden": "true"}),
      el("div", {classe: "item"},
        el("div", {classe: "titulo-item", texto: semPonto(h.resumo || "Análise sem resumo")}),
        el("div", {classe: "suave", texto: quandoLegivel(String(h.quando).slice(0, 16).replace("T", " ")) +
          (h.videos ? ` · ${h.videos} vídeos lidos` : "")}))));
  if (!lista.children.length) lista.append(el("p", {classe: "suave", texto: "Nenhuma análise anterior ainda."}));
}
// uso do plano do Claude (o PC manda no monitor; acima do teto os agentes param até renovar)
function desenharLimite() {
  const l = (estado.monitor || {}).limite, caixa = $("limite-claude");
  caixa.hidden = !(l && (l.janelas || []).length);
  if (caixa.hidden) return;
  caixa.classList.toggle("travado", !!l.travado);
  caixa.replaceChildren(
    el("div", {classe: "titulo-aba"}, el("div", {classe: "titulo-item", texto: "Uso do Claude"}),
      el("span", {classe: "suave", texto: `teto de ${l.teto}%`})),
    ...l.janelas.map((j) => {
      const barra = el("div", {classe: "limite-cheio" + (j.uso >= l.teto ? " acima" : j.uso >= l.teto - 10 ? " perto" : "")});
      barra.style.width = Math.min(100, j.uso) + "%";
      return el("div", {classe: "limite-janela"},
        el("div", {classe: "limite-rotulo"}, el("span", {texto: j.nome.charAt(0).toUpperCase() + j.nome.slice(1)}),
          el("b", {texto: j.uso + "%"})),
        el("div", {classe: "limite-trilho"}, barra),
        el("div", {classe: "suave", texto: "renova " + j.renova}));
    }),
    el("p", {classe: "suave limite-nota", texto: l.travado ?
      "Passou do teto: os agentes estão parados e voltam sozinhos quando a janela renovar." :
      "Acima do teto, os agentes param sozinhos e voltam quando a janela renovar."}));
}
// o texto que a IA escreveu no prompt (Markdown simples) vira parágrafos, títulos e listas, sempre por textContent
function textoSimples(caixa, texto) {
  caixa.replaceChildren();
  let lista = null;
  const limpo = (t) => t.replace(/\*\*/g, "").replace(/`/g, "").trim();
  for (const linha of String(texto || "").split("\n")) {
    const t = linha.trim();
    if (!t) { lista = null; continue; }
    if (/^#+\s/.test(t)) { lista = null; caixa.append(el("h3", {texto: limpo(t.replace(/^#+\s*/, ""))})); continue; }
    if (/^[-*]\s/.test(t)) {
      if (!lista) { lista = el("ul"); caixa.append(lista); }
      lista.append(el("li", {texto: limpo(t.slice(2))})); continue;
    }
    lista = null;
    caixa.append(el("p", {classe: /^\*\*.*\*\*$/.test(t) ? "destaque" : "", texto: limpo(t)}));
  }
}
function falaDoCarlos() {  // o chefe no topo da aba: a última coisa que ele disse e a conversa
  const ed = (estado.diretor && estado.diretor.ultima) || {}, fala = ultimaDoCarlos(), nova = conversaNova();
  return [el("div", {classe: "carlos-topo"}, el("span", {classe: "carlos-rosto"}, icone("carlos")),
      el("div", {classe: "conversa-quem"}, el("b", {texto: "Carlos"}), el("span", {classe: "suave-escuro", texto: "diretor da equipe"})),
      ed.chave ? el("div", {classe: "carlos-nota"}, el("b", {texto: `${ed.nota}/10`}), el("span", {classe: "suave-escuro", texto: "nota da equipe"})) : null),
    el("p", {classe: "carlos-fala", texto: fala ? fala.texto : "A primeira cobrança sai às 10h ou às 22h."}),
    el("div", {classe: "carlos-acoes"},
      el("button", {type: "button", classe: "principal", onclick: () => abrirConversa()}, icone("balao"), nova ? "Ver a resposta" : "Falar com o Carlos"),
      ed.chave ? el("button", {type: "button", classe: "carlos-cobranca", texto: "Ver a cobrança", onclick: () => abrirAgente("diretor")}) : null)];
}
function desenharMonitor() {
  const m = estado.monitor;
  $("monitor-quando").textContent = m ? "atualizado " + haQuanto(m.atualizado) : "";
  const saude = equipeDoMonitor(), equipe = saude.filter((a) => a.id !== "diretor" || !temCarlos());
  const peso = (a) => ({erro: 0, rodando: 1, espera: 2, ok: 3, desligada: 5}[a.s.sinal] ?? 3) + (a.id === "pc" && a.s.sinal !== "erro" ? 1.5 : 0);
  $("monitor-saude").replaceChildren(...equipe.map((a, i) => [a, i]).sort((x, y) => peso(x[0]) - peso(y[0]) || x[1] - y[1]).map(([a]) => linhaAgente(a)));
  const conta = (sinal) => equipe.filter((i) => i.s.sinal === sinal).length, erros = conta("erro"), esperas = conta("espera");
  $("equipe-contagem").textContent = [`${conta("ok") + conta("rodando")} em dia`, esperas ? `${esperas} esperando` : "",
    erros ? `${erros} ${erros === 1 ? "precisa" : "precisam"} de você` : ""].filter(Boolean).join(" · ");
  $("alerta-monitor").hidden = !(saude.some((i) => i.s.sinal === "erro") || conversaNova());
  const hoje = agoraNoFuso(fuso(estado.perfil)).slice(0, 10);
  const criadosHoje = ((m && m.videos) || []).filter((v) => v.criado.slice(0, 10) === hoje).length;
  const postadosHoje = Object.keys(estado.slots || {}).filter((k) => k.slice(0, 10) === hoje && estado.slots[k].slug).length;
  $("monitor-resumo").replaceChildren(
    ...(temCarlos() ? falaDoCarlos() : [el("div", {classe: "rotulo", texto: "Agora"}), el("div", {classe: "monitor-frase", texto: erros ?
      `${erros === 1 ? "1 parte precisa" : erros + " partes precisam"} de você` : esperas ? "Funcionando, com " + (esperas === 1 ? "1 espera" : esperas + " esperas") :
        "Tudo funcionando"})]),
    el("div", {classe: "hero-stats"},
      el("div", {classe: "hero-stat"}, el("b", {texto: String(criadosHoje)}), el("span", {texto: "criados hoje"})),
      el("div", {classe: "hero-stat"}, el("b", {texto: String(postadosHoje)}), el("span", {texto: "postados hoje"})),
      el("div", {classe: "hero-stat"}, el("b", {texto: String((m && m.producao && m.producao.esperando) || 0)}),
        el("span", {texto: "para aprovar"}))));
  // vídeos que a IA criou
  const lista = $("monitor-videos"); lista.replaceChildren();
  const videos = (m && m.videos) || [];
  const esperando = videos.filter((v) => v.situacao === "esperando aprovação").length;
  $("monitor-contagem").textContent = videos.length ? `${videos.length} mais recentes · ${esperando} para aprovar` : "";
  for (const v of videos) {
    const naFila = estado.fila.find((i) => (i.dados.slug || i.nome.replace(/^\d+-|\.json$/g, "")) === v.slug);
    const aprovado = naFila ? naFila.dados.aprovado === true : v.aprovado;
    const situacao = v.youtube || v.situacao === "postado" ? "postado" : aprovado ? "na fila" : "esperando aprovação";
    const capa = v.youtube ? capaDoYoutube(v.youtube) : capaDaFila(v.slug);
    const nota = typeof v.nota === "number" ? el("span", {classe: "etiqueta " + (v.nota >= 7 ? "ok" : "alerta"),
      texto: `revisão ${v.nota}/10`}) : el("span", {classe: "etiqueta", texto: "sem revisão"});
    const acoes = situacao === "esperando aprovação" && naFila ? el("div", {classe: "acoes"},
      el("button", {type: "button", classe: "aprovar desligado", texto: "Aprovar", onclick: () => mudarAprovacao(naFila, true)
        .then(() => desenharMonitor())})) :
      v.youtube ? el("div", {classe: "acoes"}, el("a", {classe: "discreto botao-link", href: `https://youtu.be/${encodeURIComponent(v.youtube)}`,
        target: "_blank", rel: "noopener noreferrer"}, "Ver no YouTube", icone("fora"))) : null;
    lista.append(el("div", {classe: "cartao item" + (v.erro ? " com-erro" : "")},
      el("div", {classe: "linha-item"}, el("div", {classe: "titulo-item", texto: v.titulo}), capa),
      el("div", {classe: "etiquetas"},
        el("span", {classe: "etiqueta " + (situacao === "postado" ? "ok" : situacao === "na fila" ? "quando" : "espera"), texto: situacao}),
        nota,
        v.duracao_s ? el("span", {classe: v.duracao_s > LONGO_S ? "etiqueta espera" : "etiqueta", texto: `${Math.round(v.duracao_s)} s`}) : null,
        v.sozinha ? el("span", {classe: "etiqueta", texto: "leva automática"}) : null,
        v.criado ? el("span", {classe: "etiqueta", texto: "criado " + quandoLegivel(v.criado.slice(0, 16))}) : null),
      ...(v.pontos || []).map((t) => el("div", {classe: "ponto-revisao", texto: t})),
      acoes));
  }
  if (!videos.length) lista.append(el("p", {classe: "suave", texto: m ? "A IA ainda não criou vídeos neste canal." :
    "Os vídeos aparecem aqui quando o PC mandar o monitor."}));
  // levas
  const levas = $("monitor-levas"); levas.replaceChildren();
  for (const l of ((m && m.levas) || []).slice(0, 6)) {
    const ok = l.feitos > 0 && l.feitos >= l.pedidos, nada = !l.feitos;
    levas.append(el("div", {classe: "cartao rodada"},
      el("span", {classe: "ponto " + (ok ? "ok" : nada ? "erro" : "rodando"), "aria-hidden": "true"}),
      el("div", {classe: "item"},
        el("div", {classe: "titulo-item", texto: `${l.feitos} de ${l.pedidos} ${l.pedidos === 1 ? "vídeo" : "vídeos"}`}),
        el("div", {classe: "suave", texto: quandoLegivel(l.quando.slice(0, 16)) + (nada ? " · nenhum vídeo saiu" : "")}))));
  }
  if (!levas.children.length) levas.append(el("p", {classe: "suave", texto: "Nenhuma leva ainda."}));
  desenharLimite();
  if (!$("tela-agente").hidden && estado.agente) desenharAgente();
}

// ---------- Criar (pedidos à IA em controle/criar.json; o PC atende e devolve a situação no monitor) ----------
const criarForm = {modo: "tema", quantidade: 1};
const SITUACAO_PEDIDO = {enviado: ["espera", "enviado"], esperando: ["espera", "esperando"], criando: ["quando", "criando agora"],
  pronto: ["ok", "pronto"], erro: ["alerta", "não deu certo"], cancelado: ["", "cancelado"]};
const ehDaIA = (d) => !["pronto", "corte"].includes(d.tipo) && Array.isArray(d.cenas);
function pcParado() {
  const m = estado.monitor;
  return !m || (Date.now() - Date.parse(m.atualizado)) / 36e5 > ((m.pc || {}).nuvem ? 26 : ((m.pc || {}).parado_h || 2));
}
const naNuvem = () => !!((estado.monitor || {}).pc || {}).nuvem;  // produção inteira na nuvem: o PC pode ficar desligado
const pedidoEnviado = () => naNuvem() ? "Pedido enviado. A nuvem começa em alguns minutos." :
  pcParado() ? "Pedido guardado. O PC está desligado: a IA começa quando ele ligar." : "Pedido enviado. O PC começa em até 15 minutos.";
function pedidosComSituacao() {
  const doPc = Object.fromEntries((((estado.monitor || {}).pedidos) || []).map((p) => [p.id, p]));
  return [...((estado.criar || {}).pedidos || [])].reverse().map((p) => ({...p, ...(doPc[p.id] || {
    situacao: "enviado", texto: naNuvem() ? "Enviado. A nuvem começa em alguns minutos." :
      pcParado() ? "O PC está desligado: o pedido espera ele ligar." : "Enviado. O PC pega em até 15 minutos."})}));
}
// ---------- Ideias de hoje (pauta do olheiro de tendências, lida do monitor) ----------
const URGENCIA = {hoje: ["espera", "em alta hoje"], semana: ["quando", "esta semana"], sempre: ["", "a qualquer hora"]};
const FONTE = {tendencia: "Google", youtube: "YouTube", busca: "o que o público busca", comentario: "comentários", calendario: "data do ano", canal: "o que já funcionou"};
function temaDaIdeia(i) {  // o mesmo texto que o PC usa (olheiro.como_tema): o PC marca a ideia como usada por ele
  const extra = ` (tipo ${i.tipo}${i.gancho ? `; capa: ${i.gancho}` : ""})`;
  return i.tema.slice(0, 200 - extra.length) + extra;
}
function desenharPauta() {
  const pauta = (estado.monitor || {}).pauta || {};
  const ideias = (pauta.ideias || []).filter((i) => !i.usada).slice(0, 8);
  $("pauta").hidden = !ideias.length;
  if (!ideias.length) return;
  $("pauta-quando").textContent = pauta.atualizado ? "feita " + haQuanto(pauta.atualizado) : "";
  textoSimples($("pauta-resumo"), pauta.resumo || "");
  const pedidas = new Set(((estado.criar || {}).pedidos || []).map((p) => p.ideia).filter(Boolean));
  const lista = $("pauta-ideias"); lista.replaceChildren();
  for (const i of ideias) {
    const [classe, rotulo] = URGENCIA[i.urgencia] || URGENCIA.semana;
    const longo = i.formato === "longo";
    lista.append(el("div", {classe: "cartao item ideia"},
      el("div", {classe: "titulo-item", texto: i.tema}),
      el("div", {classe: "etiquetas"},
        el("span", {classe: "etiqueta " + classe, texto: rotulo}),
        el("span", {classe: "etiqueta", texto: i.tipo}),
        i.potencial ? el("span", {classe: "etiqueta nota-revisao " + (i.potencial >= 7.5 ? "ok" : ""), texto: `nota ${notaBr(i.potencial)}`}) : null,
        i.vale_ate ? el("span", {classe: "etiqueta alerta", texto: `vale até ${i.vale_ate.slice(8, 10)}/${i.vale_ate.slice(5, 7)}`}) : null,
        longo ? el("span", {classe: "etiqueta quando", texto: "episódio longo"}) : null,
        el("span", {classe: "etiqueta", texto: "fonte: " + (FONTE[i.fonte] || i.fonte)})),
      i.gancho ? el("div", {classe: "ideia-capa", texto: `Capa: “${i.gancho}”`}) : null,
      i.primeira_fala ? el("div", {classe: "ideia-porque", texto: `Começa assim: “${i.primeira_fala}”`}) : null,
      el("div", {classe: "ideia-porque", texto: i.por_que}),
      el("div", {classe: "acoes"}, longo ?
        el("span", {classe: "suave", texto: "Entra no episódio de sábado, se você não pedir outro tema."}) :
        pedidas.has(i.id) ? el("span", {classe: "etiqueta ok", texto: "pedido"}) :
        el("button", {type: "button", classe: "discreto", texto: "Pedir este vídeo", onclick: () => pedirIdeia(i)}))));
  }
}
async function pedirIdeia(i) {
  if (!confirm(`Pedir à IA o vídeo "${i.tema.slice(0, 90)}"? Usa o plano do Claude.`)) return;
  const agora = new Date();
  const id = agora.toISOString().slice(0, 16).replace(/[-:T]/g, "") + "-" + Math.random().toString(36).slice(2, 6);
  try {
    await gravarPedidos((ps) => [...ps, {id, tema: temaDaIdeia(i), quantidade: 1, quando: agora.toISOString(), ideia: i.id}],
      "celular: pedido de vídeo da pauta");
    aviso(pedidoEnviado());
  } catch (e) { aviso("Não enviou o pedido: " + e.message, true); }
  desenharCriar();
}
function desenharCriar() {
  desenharPauta();
  const saude = saudeDoMonitor().slice(0, 2);  // PC e vídeos automáticos
  const pior = saude.find((i) => i.s.sinal === "erro") || saude.find((i) => ["espera", "rodando"].includes(i.s.sinal)) || saude[0];
  const sistema = $("criar-sistema");
  sistema.className = "cartao saude criar-sistema saude-" + (SINAL[pior.s.sinal] || "espera");
  sistema.replaceChildren(el("span", {classe: "ponto " + (SINAL[pior.s.sinal] || "espera"), "aria-hidden": "true"}),
    el("div", {classe: "item"}, el("div", {classe: "rotulo", texto: "Sistema agora"}),
      el("div", {classe: "titulo-item", texto: semPonto(saude.map((i) => i.s.frase).join(" "))})),
    icone("direita"));
  sistema.title = "Abrir os Agentes";
  $("criar-quando").textContent = !estado.monitor ? "" : naNuvem() ? "última rodada da nuvem " + haQuanto(estado.monitor.atualizado) :
    "PC visto " + haQuanto(estado.monitor.atualizado);
  const lista = $("criar-pedidos"); lista.replaceChildren();
  for (const p of pedidosComSituacao().slice(0, 10)) {
    const [classe, rotulo] = SITUACAO_PEDIDO[p.situacao] || ["", p.situacao];
    const cancelavel = ["enviado", "esperando"].includes(p.situacao);
    lista.append(el("div", {classe: "cartao item pedido"},
      el("div", {classe: "linha-item"},
        el("span", {classe: "ponto " + (p.situacao === "criando" ? "rodando" : p.situacao === "pronto" ? "ok" :
          p.situacao === "erro" ? "erro" : "espera"), "aria-hidden": "true"}),
        el("div", {classe: "titulo-item", texto: p.tema || "A IA escolhe o tema"})),
      el("div", {classe: "etiquetas"},
        el("span", {classe: "etiqueta " + classe, texto: rotulo}),
        el("span", {classe: "etiqueta", texto: `${p.quantidade} ${p.quantidade === 1 ? "vídeo" : "vídeos"}`}),
        p.quando ? el("span", {classe: "etiqueta", texto: "pedido " + haQuanto(p.quando)}) : null),
      el("div", {classe: "suave", texto: p.texto || ""}),
      ...(p.titulos || []).map((t) => el("div", {classe: "pedido-titulo", texto: t})),
      p.situacao === "pronto" ? el("div", {classe: "acoes"}, el("button", {type: "button", classe: "discreto",
        onclick: () => abrirAba("fila")}, "Ver na Fila", icone("direita"))) : null,
      cancelavel ? el("div", {classe: "acoes"}, el("button", {type: "button", classe: "discreto",
        texto: "Cancelar pedido", onclick: () => cancelarPedido(p.id)})) : null));
  }
  if (!lista.children.length) lista.append(el("p", {classe: "suave", texto: "Nenhum pedido ainda."}));
}
function mudarModo(modo) {
  criarForm.modo = modo;
  for (const b of $("criar-modo").querySelectorAll("button")) b.classList.toggle("ativo", b.dataset.modo === modo);
  $("criar-tema-campo").hidden = modo !== "tema";
  $("criar-ia-texto").hidden = modo === "tema";
}
async function gravarPedidos(mudar, mensagem) {
  const atual = await lerJson(`${base()}/controle/criar.json`) || {};  // lido de novo: outro aparelho pode ter pedido
  const pedidos = mudar(Array.isArray(atual.pedidos) ? atual.pedidos : []).slice(-20);
  await gravar([{caminho: `${base()}/controle/criar.json`, conteudo: json({pedidos})}], mensagem);
  estado.criar = {pedidos};
}
async function pedir() {
  const tema = criarForm.modo === "tema" ? $("criar-tema").value.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (criarForm.modo === "tema" && tema.length < 8) return aviso("Escreva a ideia do vídeo (ou toque em \"A IA escolhe\").", true);
  const q = criarForm.quantidade;
  if (!confirm(`Pedir ${q} ${q === 1 ? "vídeo" : "vídeos"} à IA${tema ? ` sobre "${tema.slice(0, 80)}"` : ""}? Usa o plano do Claude.`)) return;
  const agora = new Date();
  const id = agora.toISOString().slice(0, 16).replace(/[-:T]/g, "") + "-" + Math.random().toString(36).slice(2, 6);
  $("botao-pedir").disabled = true;
  try {
    await gravarPedidos((ps) => [...ps, {id, tema, quantidade: q, quando: agora.toISOString()}], "celular: pedido de vídeo à IA");
    $("criar-tema").value = ""; contarTema();
    aviso(pedidoEnviado());
  } catch (e) { aviso("Não enviou o pedido: " + e.message, true); }
  finally { $("botao-pedir").disabled = false; }
  desenharCriar();
}
async function cancelarPedido(id) {
  if (!confirm("Cancelar este pedido? Se a IA ainda não começou, ele não é feito.")) return;
  try {
    await gravarPedidos((ps) => ps.filter((p) => p.id !== id), "celular: cancelar pedido de vídeo");
    aviso("Pedido cancelado.");
  } catch (e) { aviso("Não cancelou: " + e.message, true); }
  desenharCriar();
}
function contarTema() { $("criar-tema-conta").textContent = `${$("criar-tema").value.length}/300`; }

// ---------- Postados e rodadas (dentro do Monitor) ----------
async function desenharLinks() {
  const lista = $("links"); lista.replaceChildren();
  const porSlug = {};
  for (const [quando, s] of Object.entries(estado.slots || {})) porSlug[s.slug] = quando;
  const itens = Object.entries(estado.publicados || {}).filter(([, ids]) => ids && ids.youtube)
    .map(([slug, ids]) => ({slug, id: ids.youtube, quando: porSlug[slug] || ""}))
    .sort((a, b) => b.quando.localeCompare(a.quando));
  // título e visualizações de verdade vêm dos Números (o postados.json só tem o nome do arquivo)
  const doCanal = Object.fromEntries(((estado.numeros || {}).videos || []).map((v) => [v.id, v]));
  const mostrar = estado.maisPostados ? 30 : 8;
  $("botao-mais-postados").hidden = itens.length <= mostrar;
  for (const i of itens.slice(0, mostrar)) {
    const v = doCanal[i.id];
    const nome = (v && v.titulo) || estado.titulos[i.slug] || i.slug.replace(/-/g, " ");
    lista.append(el("a", {classe: "cartao video link", href: `https://youtu.be/${encodeURIComponent(i.id)}`, target: "_blank", rel: "noopener noreferrer"},
      capaDoYoutube(i.id, "capa"),
      el("div", {classe: "item"},
        el("div", {classe: "titulo-item", texto: nome.charAt(0).toUpperCase() + nome.slice(1)}),
        el("div", {classe: "metricas"},
          i.quando ? el("span", {classe: "hora", texto: quandoLegivel(i.quando)}) : null,
          v ? el("span", {title: "visualizações"}, icone("olho"), fmt(v.views)) : null))));
  }
  if (!itens.length) lista.append(el("p", {classe: "suave", texto: "Nenhum vídeo postado ainda."}));
  const rodadas = $("rodadas"); rodadas.replaceChildren();
  try {
    const r = await gh("GET", `/repos/${estado.repo}/actions/runs?per_page=6`);
    for (const run of (r && r.workflow_runs) || []) {
      const ok = run.conclusion === "success", rodando = run.status !== "completed";
      const quando = new Date(run.created_at).toLocaleString("pt-BR", {dateStyle: "short", timeStyle: "short"});
      rodadas.append(el("div", {classe: "cartao rodada"},
        el("span", {classe: "ponto " + (rodando ? "rodando" : ok ? "ok" : "erro"), "aria-hidden": "true"}),
        el("div", {classe: "item"},
          el("div", {classe: "titulo-item", texto: `${run.name} · ${run.event === "schedule" ? "agenda" : run.event === "push" ? "celular" : "chamada"}`}),
          el("div", {classe: rodando ? "suave" : ok ? "ok-texto" : "erro", texto: `${rodando ? "rodando" : ok ? "deu certo" : "falhou"} · ${quando}`}))));
    }
  } catch { rodadas.append(el("p", {classe: "suave", texto: "Para ver as rodadas, a chave precisa de Actions: Read-only."})); }
}

// ---------- abas ----------
function abrirAba(aba) {
  estado.aba = aba; estado.agente = null;
  if (location.hash.startsWith("#agente-")) history.replaceState(null, "", location.pathname + location.search);
  mostrar("tela-" + aba);
  for (const b of $("abas").querySelectorAll("button")) b.classList.toggle("ativa", b.dataset.aba === aba);
  window.scrollTo(0, 0);
}

document.addEventListener("DOMContentLoaded", () => {
  $("botao-entrar").addEventListener("click", entrar);
  $("chave").addEventListener("keydown", (e) => { if (e.key === "Enter") entrar(); });
  $("botao-enviar").addEventListener("click", enviar);
  $("botao-pedir").addEventListener("click", pedir);
  $("criar-tema").addEventListener("input", contarTema);
  $("criar-sistema").addEventListener("click", () => abrirAba("monitor"));
  $("botao-voltar-agentes").addEventListener("click", voltarAgentes);
  $("botao-revisar-faltam").addEventListener("click", pedirRevisao);
  $("botao-semana-anterior").addEventListener("click", () => { estado.semanaVista = (estado.semanaVista || 0) + 1; desenharSemana(); });
  $("agente-abrir-pauta").addEventListener("click", () => abrirAba("criar"));
  $("agente-abrir-comentarios").addEventListener("click", () => abrirAba("comentarios"));
  $("diretor-conversar").addEventListener("click", () => abrirConversa());
  window.addEventListener("popstate", () => {  // o voltar do celular sai da página do agente
    if (location.hash === "#conversa") return;  // a conversa cuida dela (conversa.js)
    const id = location.hash.startsWith("#agente-") ? location.hash.slice(8) : "";
    if (id) { if (estado.agente !== id) abrirAgente(id); } else if (!$("tela-agente").hidden) abrirAba("monitor");
  });
  for (const b of $("criar-modo").querySelectorAll("button")) b.addEventListener("click", () => mudarModo(b.dataset.modo));
  for (const b of $("criar-quantidade").querySelectorAll("button"))
    b.addEventListener("click", () => {
      criarForm.quantidade = Number(b.dataset.q);
      for (const o of $("criar-quantidade").querySelectorAll("button")) o.classList.toggle("ativo", o === b);
    });
  $("titulo").addEventListener("input", contarTitulo);
  $("video").addEventListener("change", mostrarPrevia);
  for (const b of $("numeros-ordem").querySelectorAll("button"))
    b.addEventListener("click", () => {
      estado.ordemNumeros = b.dataset.ordem;
      for (const o of $("numeros-ordem").querySelectorAll("button")) o.classList.toggle("ativo", o === b);
      desenharNumeros();
    });
  $("botao-salvar-horarios").addEventListener("click", salvarHorarios);
  $("botao-mais-postados").addEventListener("click", () => { estado.maisPostados = true; desenharLinks(); });
  $("botao-mais-horario").addEventListener("click", () => { if (rascunho.horarios.length < 8) { rascunho.horarios.push("12:00"); campos(); } });
  $("botao-sair").addEventListener("click", () => { if (confirm("Apagar a chave deste celular?")) sair(); });
  $("botao-atualizar").addEventListener("click", () => carregar().catch((e) => aviso(e.message, true)));
  for (const id of ["botao-atualizar-numeros", "botao-atualizar-comentarios"])
    $(id).addEventListener("click", () => atualizarAgora($(id)));
  for (const b of $("comentarios-filtro").querySelectorAll("button"))
    b.addEventListener("click", () => {
      estado.filtroComentarios = b.dataset.filtro;
      for (const o of $("comentarios-filtro").querySelectorAll("button")) o.classList.toggle("ativo", o === b);
      desenharComentarios();
    });
  for (const b of $("abas").querySelectorAll("button")) b.addEventListener("click", () => abrirAba(b.dataset.aba));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && estado.perfil) carregar().catch(() => {}); });
  iniciar();
});
