const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { exec } = require('child_process');
const os = require('os');
const dns = require('dns').promises;
const fs = require('fs').promises;

let mainWindow;

// Get the path for storing window state
function getWindowStateFilePath() {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'window-state.json');
}

// Load saved window state
async function loadWindowState() {
  try {
    const filePath = getWindowStateFilePath();
    const data = await fs.readFile(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    // Return default state if file doesn't exist or is invalid
    return {
      width: 1920,
      height: 1080,
      x: undefined,
      y: undefined
    };
  }
}

// Save window state
async function saveWindowState() {
  if (!mainWindow) return;

  try {
    const bounds = mainWindow.getBounds();
    const filePath = getWindowStateFilePath();
    await fs.writeFile(filePath, JSON.stringify(bounds, null, 2), 'utf8');
  } catch (error) {
    console.error('Error saving window state:', error);
  }
}

async function createWindow() {
  // Load saved window state
  const windowState = await loadWindowState();

  mainWindow = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    x: windowState.x,
    y: windowState.y,
    backgroundColor: '#020814',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    frame: true,
    title: 'Network Trace Visualizer'
  });

  mainWindow.loadFile('index.html');

  // Open DevTools in development
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  // Save window state when it's moved or resized
  mainWindow.on('resize', saveWindowState);
  mainWindow.on('move', saveWindowState);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC handler for traceroute
ipcMain.handle('traceroute', async (event, target) => {
  return new Promise((resolve) => {
    // Determine the correct command based on platform
    const isWindows = os.platform() === 'win32';
    const command = isWindows
      ? `tracert -d -h 15 ${target}`
      : `traceroute -n -m 15 ${target}`;

    // Execute traceroute command
    exec(command, { timeout: 60000 }, (error, stdout, stderr) => {
      if (error) {
        if (error.killed && error.signal === 'SIGTERM') {
          console.error('Traceroute timeout: Command took longer than 60 seconds');
        } else {
          console.error('Traceroute error:', error);
        }
        resolve([]);
        return;
      }

      // Parse the output
      const hops = parseTracerouteOutput(stdout, isWindows);
      resolve(hops);
    });
  });
});

// Parse traceroute output into structured hop data
function parseTracerouteOutput(output, isWindows) {
  const hops = [];
  const lines = output.split('\n');

  for (const line of lines) {
    // Skip header lines
    if (!line.trim() || line.includes('Tracing route') || line.includes('traceroute')) {
      continue;
    }

    // Extract IP address from the line
    const ipMatch = line.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);

    if (ipMatch) {
      const ip = ipMatch[1];

      // Extract hop number
      let hopNumber = hops.length + 1;
      const hopMatch = line.match(/^\s*(\d+)/);
      if (hopMatch) {
        hopNumber = parseInt(hopMatch[1]);
      }

      // Extract RTT (round trip time)
      let rtt = 0;
      const rttMatch = isWindows
        ? line.match(/(\d+)\s*ms/)
        : line.match(/(\d+\.\d+)\s*ms/);
      if (rttMatch) {
        rtt = parseFloat(rttMatch[1]);
      }

      hops.push({
        hop: hopNumber,
        ip: ip,
        rtt: rtt,
        name: ip
      });
    }
  }

  return hops;
}

// IPC handler to get local IP
ipcMain.handle('get-local-ip', async () => {
  const interfaces = os.networkInterfaces();

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }

  return '127.0.0.1';
});

// IPC handler for DNS resolution
ipcMain.handle('resolve-dns', async (event, hostname) => {
  try {
    const addresses = await dns.resolve4(hostname);
    // Return the first IP address
    return addresses && addresses.length > 0 ? addresses[0] : null;
  } catch (error) {
    console.error('DNS resolution error:', error);
    return null;
  }
});

// Get the path for storing trace history
function getHistoryFilePath() {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'trace-history.xml');
}

// IPC handler to save trace history
ipcMain.handle('save-trace-history', async (event, xmlContent) => {
  try {
    const filePath = getHistoryFilePath();
    await fs.writeFile(filePath, xmlContent, 'utf8');
    console.log('Trace history saved to:', filePath);
    return { success: true, path: filePath };
  } catch (error) {
    console.error('Error saving trace history:', error);
    return { success: false, error: error.message };
  }
});

// IPC handler to load trace history
ipcMain.handle('load-trace-history', async () => {
  try {
    const filePath = getHistoryFilePath();
    const xmlContent = await fs.readFile(filePath, 'utf8');
    console.log('Trace history loaded from:', filePath);
    return { success: true, data: xmlContent };
  } catch (error) {
    // File might not exist yet - that's okay
    if (error.code === 'ENOENT') {
      console.log('No trace history file found (first run)');
      return { success: true, data: null };
    }
    console.error('Error loading trace history:', error);
    return { success: false, error: error.message };
  }
});
