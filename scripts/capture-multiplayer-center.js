'use strict';

const path = require('node:path');
const { chromium } = require('playwright');

const output = path.join(__dirname, '..', 'evidence', 'multiplayer-center.png');
const fileUrl = `file:///${path.join(__dirname, '..', 'math-attack.html').replace(/\\/g, '/')}`;

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto(fileUrl, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      document.querySelectorAll('.overlay, .screen').forEach(el => el.classList.remove('active'));
      document.getElementById('loginOverlay')?.classList.add('hidden');
      document.getElementById('studentWorkspace')?.classList.remove('hidden');
      window.lanConnectServer = () => {
        document.getElementById('lanConnect').style.display = 'none';
        document.getElementById('lanLobby').classList.add('visible');
        document.getElementById('lanServerOk').textContent = 'Servidor conectado';
        renderLanRooms([
          { id: 'sala-aula', name: 'Arena del salón', host: 'Fernanda', playerCount: 2, maxPlayers: 4 },
          { id: 'sala-reto', name: 'Reto relámpago', host: 'Miguel', playerCount: 1, maxPlayers: 2 }
        ]);
      };
      const online = document.querySelector('#workspaceSidebar .workspace-nav-item[onclick*="selectWorkspaceMode(this,' + "'online'" + ')"]');
      selectWorkspaceMode(online, 'online');
    });
    await page.waitForTimeout(350);
    const panel = page.locator('#workspaceActivityCard');
    if (!(await panel.count())) throw new Error('No se encontró el panel central del espacio de alumno.');
    const desktopState = await page.evaluate(() => ({
      title: document.querySelector('#lanLobby .workspace-mp-heading h3')?.textContent,
      manualIpField: Boolean(document.querySelector('#lanIpInput')),
      createAction: Boolean(document.querySelector('#lanLobby .workspace-mp-create button[onclick="lanCreateRoom()"]')),
      roomsList: Boolean(document.querySelector('#lanLobby #lanRoomsList')),
    }));
    if (desktopState.title !== 'Juega con tu grupo' || desktopState.manualIpField || !desktopState.createAction || !desktopState.roomsList) {
      throw new Error(`El panel central no muestra el lobby rediseñado: ${JSON.stringify(desktopState)}`);
    }
    await panel.screenshot({ path: output });
    console.log(`Captura lista: ${output}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);
    const mobileState = await page.evaluate(() => {
      const create = document.querySelector('.workspace-mp-create').getBoundingClientRect();
      const rooms = document.querySelector('.workspace-mp-rooms-card').getBoundingClientRect();
      return {
        noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
        stacked: rooms.top >= create.bottom - 1,
      };
    });
    if (!mobileState.noHorizontalOverflow || !mobileState.stacked) {
      throw new Error(`La disposición móvil no cabe: ${JSON.stringify(mobileState)}`);
    }
    const mobileOutput = path.join(__dirname, '..', 'evidence', 'multiplayer-center-mobile.png');
    await panel.screenshot({ path: mobileOutput });
    console.log(`Captura móvil lista: ${mobileOutput}`);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
