// Main application logic
const App = {
  ownLocation: null,
  traceHistory: [],
  isTracing: false,
  settings: {
    animationSpeed: 'medium' // slow, medium, fast
  },

  /**
   * Initialize the application
   */
  async init() {
    console.log('Initializing Network Visualizer...');

    // Initialize the world map
    await WorldMap.init('map-canvas');

    // Get user's own location
    this.ownLocation = await GeoLocation.getOwnLocation();
    console.log('Own location:', this.ownLocation);

    // Add destination marker (user's location)
    WorldMap.addMarker(
      this.ownLocation.lat,
      this.ownLocation.lon,
      'destination',
      'You'
    );

    // Update destination info
    this.updateDestinationInfo();

    // Set up event listeners
    this.setupEventListeners();

    // Load saved trace history
    await this.loadTraceHistory();


    // Start animation loop
    this.animate();

    console.log('Network Visualizer ready!');
  },

  /**
   * Set up UI event listeners
   */
  setupEventListeners() {
    const traceBtn = document.getElementById('trace-btn');
    const ipInput = document.getElementById('ip-input');
    const resetBtn = document.getElementById('reset-btn');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const settingsBtn = document.getElementById('settings-btn');
    const settingsPanel = document.getElementById('settings-panel');
    const settingsClose = document.getElementById('settings-close');
    const speedRadios = document.querySelectorAll('input[name="speed"]');

    traceBtn.addEventListener('click', () => this.handleTrace());

    ipInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.handleTrace();
      }
    });

    // Reset map view
    resetBtn.addEventListener('click', () => {
      WorldMap.reset();
    });

    // Clear trace history
    clearHistoryBtn.addEventListener('click', async () => {
      const confirmed = await this.showConfirm('Are you sure you want to clear all trace history?');
      if (confirmed) {
        this.clearHistory();
      }
    });

    // Settings panel toggle
    settingsBtn.addEventListener('click', () => {
      settingsPanel.classList.toggle('hidden');
    });

    settingsClose.addEventListener('click', () => {
      settingsPanel.classList.add('hidden');
    });

    // Animation speed change
    speedRadios.forEach(radio => {
      radio.addEventListener('change', (e) => {
        this.settings.animationSpeed = e.target.value;
        console.log('Animation speed changed to:', this.settings.animationSpeed);
      });
    });

    // Modal close handlers
    const modalClose = document.getElementById('modal-close');
    const modalOverlay = document.querySelector('.modal-overlay');
    
    if (modalClose) {
      modalClose.addEventListener('click', () => this.hideHopDetails());
    }
    
    if (modalOverlay) {
      modalOverlay.addEventListener('click', () => this.hideHopDetails());
    }
  },

  /**
   * Handle trace button click
   */
  async handleTrace() {
    if (this.isTracing) return;

    const ipInput = document.getElementById('ip-input');
    const targetInput = ipInput.value.trim();

    // Clear previous error
    this.showError('');

    // Validate input
    if (!targetInput) {
      this.showError('Please enter an IP address or domain name');
      return;
    }

    if (!GeoLocation.validateInput(targetInput)) {
      this.showError('Invalid IP address or domain name');
      return;
    }

    this.isTracing = true;
    this.updateStatus('Tracing...');

    const traceBtn = document.getElementById('trace-btn');
    traceBtn.disabled = true;
    traceBtn.textContent = 'TRACING...';

    try {
      // Resolve domain to IP if needed
      let targetIP = targetInput;
      if (!GeoLocation.validateIP(targetInput)) {
        this.updateStatus('Resolving domain...');
        targetIP = await GeoLocation.resolveDomain(targetInput);

        if (!targetIP) {
          this.showError('Could not resolve domain name');
          this.updateStatus('Failed');
          return;
        }

        console.log(`Resolved ${targetInput} to ${targetIP}`);
      }


      // Check if this IP or domain is already in trace history (cache check)
      // For domains, check the original input first (since IPs can change)
      // For IPs, check the IP address
      const cachedTraceIndex = this.traceHistory.findIndex(trace => {
        // If user entered a domain, match by domain name
        if (!GeoLocation.validateIP(targetInput)) {
          return trace.originalInput.toLowerCase() === targetInput.toLowerCase();
        }
        // If user entered an IP, match by IP address
        return trace.ip === targetIP;
      });
      if (cachedTraceIndex !== -1) {
        console.log(`Found cached trace for ${targetInput}, replaying...`);
        this.updateStatus('Loading from cache...');
        
        // Reset button state before replay
        this.isTracing = false;
        traceBtn.disabled = false;
        traceBtn.textContent = 'TRACE';
        
        // Small delay for visual feedback
        setTimeout(() => {
          this.replayTrace(cachedTraceIndex);
          // Clear input after replay
          ipInput.value = '';
        }, 200);
        
        return;
      }
      // Geolocate target IP
      this.updateStatus('Geolocating target...');
      const targetLocation = await GeoLocation.lookup(targetIP);

      if (!targetLocation || !targetLocation.lat || !targetLocation.lon) {
        this.showError('Could not geolocate IP address');
        return;
      }

      // Update origin info
      this.updateOriginInfo(targetLocation);

      // Clear previous markers (except destination)
      WorldMap.clearMarkers();
      WorldMap.addMarker(
        this.ownLocation.lat,
        this.ownLocation.lon,
        'destination',
        'You'
      );

      // Add origin marker
      WorldMap.addMarker(
        targetLocation.lat,
        targetLocation.lon,
        'origin',
        GeoLocation.formatLocation(targetLocation)
      );

      // Execute traceroute
      this.updateStatus('Running traceroute...');
      const hops = await Traceroute.trace(targetIP);

      console.log(`Traceroute complete: ${hops.length} hops`);

      // Add hop markers
      if (hops.length > 0) {
        hops.forEach((hop, index) => {
          WorldMap.addMarker(hop.lat, hop.lon, 'hop', '', index, hops.length);
        });
      }

      // Calculate distance
      const distance = GeoLocation.calculateDistance(
        targetLocation.lat,
        targetLocation.lon,
        this.ownLocation.lat,
        this.ownLocation.lon
      );

      // Update HUD
      this.updateConnectionDetails(targetLocation, distance, hops.length);

      // Create animated arc
      Animator.clear();
      Animator.createArc(
        targetLocation.lat,
        targetLocation.lon,
        this.ownLocation.lat,
        this.ownLocation.lon,
        hops,
        this.settings.animationSpeed
      );

      // Add to history with full trace data
      this.addToHistory(targetInput, targetIP, targetLocation, hops, distance);

      this.updateStatus('Complete');

      // Clear the input field
      ipInput.value = '';

      // Update active traces counter
      document.getElementById('active-traces').textContent =
        this.traceHistory.length.toString();

    } catch (error) {
      console.error('Trace error:', error);
      this.showError('Trace failed: ' + error.message);
      this.updateStatus('Failed');
    } finally {
      this.isTracing = false;
      traceBtn.disabled = false;
      traceBtn.textContent = 'TRACE';
    }
  },

  /**
   * Main animation loop
   */
  animate() {
    // Update animations
    Animator.update();

    // Render animations on the map canvas
    if (WorldMap.ctx && WorldMap.projection) {
      Animator.render(WorldMap.ctx, WorldMap.projection);
    }

    requestAnimationFrame(() => this.animate());
  },

  /**
   * Update destination info
   */
  updateDestinationInfo() {
    const destInfo = document.getElementById('destination-info');
    destInfo.textContent = GeoLocation.formatLocation(this.ownLocation);
  },

  /**
   * Update origin info
   */
  updateOriginInfo(location) {
    const originInfo = document.getElementById('origin-info');
    originInfo.textContent = GeoLocation.formatLocation(location);
  },

  /**
   * Update connection details
   */
  updateConnectionDetails(origin, distance, hopCount) {
    document.getElementById('distance-info').textContent = `${distance} km`;
    document.getElementById('hops-info').textContent = hopCount.toString();
    document.getElementById('total-hops').textContent = hopCount.toString();
  },

  /**
   * Update status message
   */
  updateStatus(status) {
    const statusInfo = document.getElementById('status-info');
    statusInfo.textContent = status;

    // Add glitch effect
    statusInfo.classList.add('glitch');
    setTimeout(() => statusInfo.classList.remove('glitch'), 300);
  },

  /**
   * Show error message
   */
  showError(message) {
    const errorEl = document.getElementById('error-message');
    errorEl.textContent = message;

    if (message) {
      errorEl.classList.add('glitch');
      setTimeout(() => errorEl.classList.remove('glitch'), 300);
    }
  },

  /**
   * Add trace to history
   */
  addToHistory(originalInput, ip, locationData, hops, distance) {
    const trace = {
      originalInput: originalInput,
      ip: ip,
      isDomain: originalInput !== ip,
      location: locationData,
      locationString: GeoLocation.formatLocation(locationData),
      hops: hops,
      hopCount: hops.length,
      distance: distance,
      destination: this.ownLocation,
      timestamp: new Date()
    };

    this.traceHistory.unshift(trace);

    // Keep only last 20
    if (this.traceHistory.length > 20) {
      this.traceHistory.pop();
    }

    this.updateHistoryDisplay();
    this.saveTraceHistory();
  },

  /**
   * Update history display
   */
  updateHistoryDisplay() {
    const historyLog = document.getElementById('history-log');

    if (this.traceHistory.length === 0) {
      historyLog.innerHTML = '<div class="history-item empty">No traces yet</div>';
      return;
    }

    historyLog.innerHTML = this.traceHistory.map((trace, index) => {
      const time = trace.timestamp instanceof Date
        ? trace.timestamp.toLocaleTimeString()
        : new Date(trace.timestamp).toLocaleTimeString();
      const hopCount = trace.hopCount || (trace.hops ? trace.hops.length : 0);
      const locationStr = trace.locationString || trace.location;

      // Show domain name if available, otherwise just IP
      let displayText;
      if (trace.isDomain && trace.originalInput) {
        displayText = `<span class="history-domain">${trace.originalInput}</span> <span class="history-ip-small">(${trace.ip})</span>`;
      } else {
        displayText = `<span class="history-ip">${trace.originalInput || trace.ip}</span>`;
      }

      return `
        <div class="history-item">
          <div class="history-content">
            ${displayText}
            <span class="history-location"> - ${locationStr}</span>
          </div>
          <div class="history-actions">
            <span class="history-time">${time} (<span class="hop-count-link" data-index="${index}" title="View hop details">${hopCount} hops</span>)</span>
            <button class="replay-btn" data-index="${index}" title="Replay this trace">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
                <path d="M21 3v5h-5"/>
                <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Add click handlers to replay buttons
    document.querySelectorAll('.replay-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.currentTarget.getAttribute('data-index'));
        this.replayTrace(index);
      });
    });

    // Add click handlers to hop count links
    document.querySelectorAll('.hop-count-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const index = parseInt(e.currentTarget.getAttribute('data-index'));
        this.showHopDetails(index);
      });
    });
  },

  /**
   * Replay a trace from history using saved data
   */
  replayTrace(index) {
    const trace = this.traceHistory[index];
    if (!trace) return;

    // Clear previous visualization
    WorldMap.clearMarkers();
    Animator.clear();

    // Add destination marker
    const dest = trace.destination || this.ownLocation;
    WorldMap.addMarker(dest.lat, dest.lon, 'destination', 'You');

    // Add origin marker
    const origin = trace.location;
    WorldMap.addMarker(origin.lat, origin.lon, 'origin', trace.locationString || GeoLocation.formatLocation(origin));

    // Add hop markers
    if (trace.hops && trace.hops.length > 0) {
      trace.hops.forEach((hop, index) => {
        WorldMap.addMarker(hop.lat, hop.lon, 'hop', '', index, trace.hops.length);
      });
    }

    // Update HUD
    this.updateOriginInfo(origin);
    this.updateConnectionDetails(origin, trace.distance, trace.hopCount);

    // Create animated arc
    Animator.createArc(
      origin.lat,
      origin.lon,
      dest.lat,
      dest.lon,
      trace.hops || [],
      this.settings.animationSpeed
    );

    this.updateStatus('Replaying...');

    // Visual feedback
    const ipInput = document.getElementById('ip-input');
    ipInput.value = trace.originalInput || trace.ip;
    ipInput.classList.add('glitch');
    setTimeout(() => {
      ipInput.classList.remove('glitch');
      this.updateStatus('Complete');
      // Clear the input field
      ipInput.value = '';
    }, 300);
  },


  /**
   * Show hop details modal
   */
  showHopDetails(index) {
    const trace = this.traceHistory[index];
    if (!trace || !trace.hops || trace.hops.length === 0) return;

    const modal = document.getElementById('hop-details-modal');
    const modalBody = document.getElementById('hop-details-body');

    // Build the hop details table
    let tableHTML = '<table class="hop-table"><thead><tr>';
    tableHTML += '<th>Hop #</th>';
    tableHTML += '<th>IP Address</th>';
    tableHTML += '<th>Location</th>';
    tableHTML += '<th>RTT (ms)</th>';
    tableHTML += '</tr></thead><tbody>';

    trace.hops.forEach(hop => {
      const location = hop.city && hop.country 
        ? `${hop.city}, ${hop.country}`
        : hop.country || 'Unknown';
      
      tableHTML += '<tr>';
      tableHTML += `<td class="hop-number">${hop.hop}</td>`;
      tableHTML += `<td class="hop-ip">${hop.ip}</td>`;
      tableHTML += `<td class="hop-location">${location}</td>`;
      tableHTML += `<td class="hop-rtt">${hop.rtt.toFixed(1)}</td>`;
      tableHTML += '</tr>';
    });

    tableHTML += '</tbody></table>';
    modalBody.innerHTML = tableHTML;

    // Show the modal
    modal.classList.remove('hidden');
  },


  /**
   * Show custom confirmation dialog
   */
  showConfirm(message) {
    return new Promise((resolve) => {
      const modal = document.getElementById('confirm-modal');
      const messageEl = document.getElementById('confirm-message');
      const confirmBtn = document.getElementById('confirm-ok');
      const cancelBtn = document.getElementById('confirm-cancel');
      const overlay = modal.querySelector('.modal-overlay');

      // Set message
      messageEl.textContent = message;
      
      // Show modal
      modal.classList.remove('hidden');

      const handleConfirm = () => {
        modal.classList.add('hidden');
        cleanup();
        resolve(true);
      };

      const handleCancel = () => {
        modal.classList.add('hidden');
        cleanup();
        resolve(false);
      };

      const cleanup = () => {
        confirmBtn.removeEventListener('click', handleConfirm);
        cancelBtn.removeEventListener('click', handleCancel);
        overlay.removeEventListener('click', handleCancel);
      };

      confirmBtn.addEventListener('click', handleConfirm);
      cancelBtn.addEventListener('click', handleCancel);
      overlay.addEventListener('click', handleCancel);
    });
  },
  /**
   * Hide hop details modal
   */
  hideHopDetails() {
    const modal = document.getElementById('hop-details-modal');
    modal.classList.add('hidden');
  },
  /**
   * Format timestamp
   */
  formatTime(date) {
    return date.toLocaleTimeString();
  },

  /**
   * Convert trace history to XML
   */
  tracesToXML() {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<TraceHistory>\n';

    this.traceHistory.forEach(trace => {
      xml += '  <Trace>\n';
      xml += `    <OriginalInput>${this.escapeXML(trace.originalInput || trace.ip)}</OriginalInput>\n`;
      xml += `    <IP>${this.escapeXML(trace.ip)}</IP>\n`;
      xml += `    <IsDomain>${trace.isDomain ? 'true' : 'false'}</IsDomain>\n`;
      xml += `    <Timestamp>${trace.timestamp instanceof Date ? trace.timestamp.toISOString() : trace.timestamp}</Timestamp>\n`;
      xml += `    <Distance>${trace.distance}</Distance>\n`;

      // Origin location
      xml += '    <Origin>\n';
      xml += `      <Latitude>${trace.location.lat}</Latitude>\n`;
      xml += `      <Longitude>${trace.location.lon}</Longitude>\n`;
      xml += `      <City>${this.escapeXML(trace.location.city || '')}</City>\n`;
      xml += `      <Country>${this.escapeXML(trace.location.country || '')}</Country>\n`;
      xml += `      <ISP>${this.escapeXML(trace.location.isp || '')}</ISP>\n`;
      xml += '    </Origin>\n';

      // Destination location
      const dest = trace.destination || this.ownLocation;
      xml += '    <Destination>\n';
      xml += `      <Latitude>${dest.lat}</Latitude>\n`;
      xml += `      <Longitude>${dest.lon}</Longitude>\n`;
      xml += `      <City>${this.escapeXML(dest.city || '')}</City>\n`;
      xml += `      <Country>${this.escapeXML(dest.country || '')}</Country>\n`;
      xml += '    </Destination>\n';

      // Hops
      xml += '    <Hops>\n';
      if (trace.hops && trace.hops.length > 0) {
        trace.hops.forEach(hop => {
          xml += '      <Hop>\n';
          xml += `        <Number>${hop.hop}</Number>\n`;
          xml += `        <IP>${this.escapeXML(hop.ip)}</IP>\n`;
          xml += `        <Latitude>${hop.lat}</Latitude>\n`;
          xml += `        <Longitude>${hop.lon}</Longitude>\n`;
          xml += `        <City>${this.escapeXML(hop.city || '')}</City>\n`;
          xml += `        <Country>${this.escapeXML(hop.country || '')}</Country>\n`;
          xml += `        <RTT>${hop.rtt || 0}</RTT>\n`;
          xml += '      </Hop>\n';
        });
      }
      xml += '    </Hops>\n';

      xml += '  </Trace>\n';
    });

    xml += '</TraceHistory>';
    return xml;
  },

  /**
   * Parse XML trace history
   */
  parseXML(xmlString) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

    const traces = [];
    const traceNodes = xmlDoc.getElementsByTagName('Trace');

    for (let i = 0; i < traceNodes.length; i++) {
      const traceNode = traceNodes[i];

      const trace = {
        originalInput: this.getXMLValue(traceNode, 'OriginalInput'),
        ip: this.getXMLValue(traceNode, 'IP'),
        isDomain: this.getXMLValue(traceNode, 'IsDomain') === 'true',
        timestamp: this.getXMLValue(traceNode, 'Timestamp'),
        distance: parseFloat(this.getXMLValue(traceNode, 'Distance')),
        location: {},
        destination: {},
        hops: []
      };

      // Parse origin
      const originNode = traceNode.getElementsByTagName('Origin')[0];
      if (originNode) {
        trace.location = {
          lat: parseFloat(this.getXMLValue(originNode, 'Latitude')),
          lon: parseFloat(this.getXMLValue(originNode, 'Longitude')),
          city: this.getXMLValue(originNode, 'City'),
          country: this.getXMLValue(originNode, 'Country'),
          isp: this.getXMLValue(originNode, 'ISP')
        };
        trace.locationString = GeoLocation.formatLocation(trace.location);
      }

      // Parse destination
      const destNode = traceNode.getElementsByTagName('Destination')[0];
      if (destNode) {
        trace.destination = {
          lat: parseFloat(this.getXMLValue(destNode, 'Latitude')),
          lon: parseFloat(this.getXMLValue(destNode, 'Longitude')),
          city: this.getXMLValue(destNode, 'City'),
          country: this.getXMLValue(destNode, 'Country')
        };
      }

      // Parse hops
      const hopsNode = traceNode.getElementsByTagName('Hops')[0];
      if (hopsNode) {
        const hopNodes = hopsNode.getElementsByTagName('Hop');
        for (let j = 0; j < hopNodes.length; j++) {
          const hopNode = hopNodes[j];
          trace.hops.push({
            hop: parseInt(this.getXMLValue(hopNode, 'Number')),
            ip: this.getXMLValue(hopNode, 'IP'),
            lat: parseFloat(this.getXMLValue(hopNode, 'Latitude')),
            lon: parseFloat(this.getXMLValue(hopNode, 'Longitude')),
            city: this.getXMLValue(hopNode, 'City'),
            country: this.getXMLValue(hopNode, 'Country'),
            rtt: parseFloat(this.getXMLValue(hopNode, 'RTT'))
          });
        }
      }

      trace.hopCount = trace.hops.length;
      traces.push(trace);
    }

    return traces;
  },

  /**
   * Helper to escape XML special characters
   */
  escapeXML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  },

  /**
   * Helper to get XML element value
   */
  getXMLValue(node, tagName) {
    const elements = node.getElementsByTagName(tagName);
    if (elements.length > 0 && elements[0].firstChild) {
      return elements[0].firstChild.nodeValue;
    }
    return '';
  },

  /**
   * Save trace history to XML file
   */
  async saveTraceHistory() {
    try {
      const xml = this.tracesToXML();
      const result = await window.electronAPI.saveTraceHistory(xml);
      if (result.success) {
        console.log('Trace history saved successfully');
      }
    } catch (error) {
      console.error('Error saving trace history:', error);
    }
  },

  /**
   * Load trace history from XML file
   */
  async loadTraceHistory() {
    try {
      const result = await window.electronAPI.loadTraceHistory();
      if (result.success && result.data) {
        this.traceHistory = this.parseXML(result.data);
        this.updateHistoryDisplay();
        console.log(`Loaded ${this.traceHistory.length} traces from history`);

        // Update counter
        document.getElementById('active-traces').textContent =
          this.traceHistory.length.toString();
      }
    } catch (error) {
      console.error('Error loading trace history:', error);
    }
  },


  /**
   * Clear all trace history
   */
  clearHistory() {
    this.traceHistory = [];
    this.updateHistoryDisplay();
    this.saveTraceHistory();

    // Update counter
    document.getElementById('active-traces').textContent = '0';

    // Clear current connection details
    document.getElementById('origin-info').textContent = '-';
    document.getElementById('distance-info').textContent = '-';
    document.getElementById('hops-info').textContent = '-';
    document.getElementById('total-hops').textContent = '-';
    document.getElementById('status-info').textContent = 'Standby';

    // Reset input field and button states
    const ipInput = document.getElementById('ip-input');
    const traceBtn = document.getElementById('trace-btn');

    // Clear error message first
    this.showError('');

    // Reset tracing state
    this.isTracing = false;

    // Clear markers and animations
    WorldMap.clearMarkers();
    Animator.clear();

    // Add back destination marker
    if (this.ownLocation) {
      WorldMap.addMarker(
        this.ownLocation.lat,
        this.ownLocation.lon,
        'destination',
        'You'
      );
    }

    // Reset input - use a simpler approach
    // First blur to ensure it loses any stuck focus state
    ipInput.blur();
    
    // Clear and reset attributes
    ipInput.value = '';
    ipInput.disabled = false;
    ipInput.readOnly = false;
    ipInput.setAttribute('tabindex', '0');
    
    // Reset button
    traceBtn.disabled = false;
    traceBtn.textContent = 'TRACE';

    // Use setTimeout with a longer delay to ensure DOM is fully updated
    setTimeout(() => {
      // Force input to be interactive
      ipInput.focus();
      ipInput.click(); // Simulate a click to ensure it's active
    }, 100);

    console.log('Trace history cleared');
  }
};

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => App.init());
} else {
  App.init();
}
