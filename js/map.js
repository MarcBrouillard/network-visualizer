// World map rendering module
const WorldMap = {
  canvas: null,
  ctx: null,
  width: 0,
  height: 0,
  projection: null,
  path: null,
  worldData: null,
  statesData: null,
  markers: [],
  zoom: 1,
  minZoom: 0.5,
  maxZoom: 5,
  baseScale: 0,
  translateX: 0,
  translateY: 0,
  isDragging: false,
  dragStartX: 0,
  dragStartY: 0,
  dragStartTranslateX: 0,
  dragStartTranslateY: 0,

  /**
   * Initialize the map
   */
  async init(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');

    // Set canvas size
    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Set up projection (Mercator for familiar look)
    this.setupProjection();

    // Add mouse wheel zoom
    this.setupZoom();

    // Add click-and-drag panning
    this.setupPanning();

    // Load world map data
    await this.loadWorldData();

    // Start rendering loop
    this.render();
  },

  /**
   * Resize canvas to window size
   */
  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    if (this.projection) {
      this.setupProjection();
    }
  },

  /**
   * Set up map projection
   */
  setupProjection() {
    this.baseScale = this.width / (2 * Math.PI);
    const centerX = this.width / 2 + this.translateX;
    const centerY = this.height / 1.5 + this.translateY;

    this.projection = d3.geoMercator()
      .scale(this.baseScale * this.zoom)
      .translate([centerX, centerY]);

    this.path = d3.geoPath(this.projection, this.ctx);
  },

  /**
   * Set up zoom controls
   */
  setupZoom() {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();

      // Get mouse position relative to canvas
      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Calculate zoom delta
      const zoomDelta = e.deltaY > 0 ? 0.9 : 1.1;
      const oldZoom = this.zoom;
      const newZoom = oldZoom * zoomDelta;

      // Clamp zoom level
      this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, newZoom));

      // Calculate zoom factor (actual change that happened after clamping)
      const zoomFactor = this.zoom / oldZoom;

      // Adjust translation to zoom toward mouse position
      // Calculate offset from center
      const centerX = this.width / 2;
      const centerY = this.height / 1.5;
      const offsetX = mouseX - (centerX + this.translateX);
      const offsetY = mouseY - (centerY + this.translateY);

      // Adjust translation based on zoom
      this.translateX += offsetX * (1 - zoomFactor);
      this.translateY += offsetY * (1 - zoomFactor);

      // Update projection with new zoom and translation
      this.setupProjection();
    }, { passive: false });
  },

  /**
   * Set up click-and-drag panning
   */
  setupPanning() {
    // Mouse down - start dragging
    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragStartTranslateX = this.translateX;
      this.dragStartTranslateY = this.translateY;
      this.canvas.style.cursor = 'grabbing';
    });

    // Mouse move - update pan
    this.canvas.addEventListener('mousemove', (e) => {
      if (!this.isDragging) {
        // Change cursor when hovering over canvas
        this.canvas.style.cursor = this.zoom > 1 ? 'grab' : 'default';
        return;
      }

      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;

      this.translateX = this.dragStartTranslateX + dx;
      this.translateY = this.dragStartTranslateY + dy;

      this.setupProjection();
    });

    // Mouse up - stop dragging
    const stopDragging = () => {
      if (this.isDragging) {
        this.isDragging = false;
        this.canvas.style.cursor = this.zoom > 1 ? 'grab' : 'default';
      }
    };

    this.canvas.addEventListener('mouseup', stopDragging);
    this.canvas.addEventListener('mouseleave', stopDragging);

    // Prevent text selection while dragging
    this.canvas.addEventListener('dragstart', (e) => {
      e.preventDefault();
    });
  },

  /**
   * Load world map GeoJSON data
   */
  async loadWorldData() {
    try {
      // Load world map from public API
      const response = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
      const topology = await response.json();

      // Convert TopoJSON to GeoJSON
      this.worldData = topojson.feature(topology, topology.objects.countries);

      // Load states/provinces data for detailed view
      try {
        const statesResponse = await fetch('https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json');
        const statesTopology = await statesResponse.json();
        this.statesData = topojson.feature(statesTopology, statesTopology.objects.states);
      } catch (statesError) {
        console.warn('States data not loaded:', statesError);
        this.statesData = null;
      }
    } catch (error) {
      console.error('Error loading world map:', error);
      // Create a simple fallback world outline
      this.worldData = this.createFallbackMap();
    }
  },

  /**
   * Create a simple fallback map if loading fails
   */
  createFallbackMap() {
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [-180, -90], [180, -90], [180, 90], [-180, 90], [-180, -90]
            ]]
          }
        }
      ]
    };
  },

  /**
   * Render the map
   */
  render() {
    // Clear canvas
    this.ctx.fillStyle = '#020814';
    this.ctx.fillRect(0, 0, this.width, this.height);

    if (this.worldData) {
      this.drawMap();
    }

    this.drawMarkers();
    this.drawGrid();

    // Continue animation loop
    requestAnimationFrame(() => this.render());
  },

  /**
   * Draw the world map
   */
  drawMap() {
    this.ctx.save();

    // Draw countries with glow effect
    this.ctx.strokeStyle = 'rgba(0, 217, 255, 0.2)';
    this.ctx.lineWidth = 0.5;
    this.ctx.shadowBlur = 3;
    this.ctx.shadowColor = 'rgba(0, 217, 255, 0.3)';

    this.ctx.beginPath();
    this.path(this.worldData);
    this.ctx.stroke();

    // Draw state/province boundaries when zoomed in
    if (this.zoom > 1.5 && this.statesData) {
      this.ctx.strokeStyle = 'rgba(0, 217, 255, 0.15)';
      this.ctx.lineWidth = 0.3;
      this.ctx.shadowBlur = 2;
      this.ctx.shadowColor = 'rgba(0, 217, 255, 0.2)';

      this.ctx.beginPath();
      this.path(this.statesData);
      this.ctx.stroke();
    }

    this.ctx.restore();
  },

  /**
   * Draw coordinate grid
   */
  drawGrid() {
    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(0, 217, 255, 0.05)';
    this.ctx.lineWidth = 0.5;

    // Draw latitude lines
    for (let lat = -80; lat <= 80; lat += 20) {
      this.ctx.beginPath();
      const startPoint = this.projection([-180, lat]);
      const endPoint = this.projection([180, lat]);
      if (startPoint && endPoint) {
        this.ctx.moveTo(startPoint[0], startPoint[1]);
        this.ctx.lineTo(endPoint[0], endPoint[1]);
        this.ctx.stroke();
      }
    }

    // Draw longitude lines
    for (let lon = -180; lon <= 180; lon += 30) {
      this.ctx.beginPath();
      const startPoint = this.projection([lon, -90]);
      const endPoint = this.projection([lon, 90]);
      if (startPoint && endPoint) {
        this.ctx.moveTo(startPoint[0], startPoint[1]);
        this.ctx.lineTo(endPoint[0], endPoint[1]);
        this.ctx.stroke();
      }
    }

    this.ctx.restore();
  },

  /**
   * Add a marker to the map
   */
  addMarker(lat, lon, type = 'default', label = '', hopIndex = 0, totalHops = 0) {
    const marker = {
      lat,
      lon,
      type,
      label,
      hopIndex,
      totalHops,
      pulse: 0,
      createdAt: Date.now()
    };

    this.markers.push(marker);
    return marker;
  },

  /**
   * Clear all markers
   */
  clearMarkers() {
    this.markers = [];
  },

  /**
   * Draw markers
   */
  drawMarkers() {
    const now = Date.now();

    this.markers.forEach(marker => {
      const point = this.projection([marker.lon, marker.lat]);
      if (!point) return;

      const [x, y] = point;

      // Pulse animation
      marker.pulse = ((now - marker.createdAt) % 2000) / 2000;

      this.ctx.save();

      // Determine color based on type
      let color;
      switch (marker.type) {
        case 'origin':
          color = 'rgba(255, 0, 0, ';  // Pure red
          break;
        case 'destination':
          color = 'rgba(0, 100, 255, '; // Pure blue
          break;
        case 'hop':
          // Gradient from red to blue based on hop position
          if (marker.totalHops > 0) {
            const t = marker.hopIndex / (marker.totalHops + 1);
            const r = Math.round(255 * (1 - t));
            const g = 0;
            const b = Math.round(255 * t);
            color = `rgba(${r}, ${g}, ${b}, `;
          } else {
            color = 'rgba(128, 0, 128, '; // Purple fallback
          }
          break;
        default:
          color = 'rgba(0, 217, 255, ';
      }

      // Draw pulsing circle
      const pulseRadius = 5 + marker.pulse * 10;
      const pulseOpacity = 1 - marker.pulse;

      this.ctx.beginPath();
      this.ctx.arc(x, y, pulseRadius, 0, Math.PI * 2);
      this.ctx.strokeStyle = color + (pulseOpacity * 0.5) + ')';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();

      // Draw center dot
      this.ctx.beginPath();
      this.ctx.arc(x, y, 4, 0, Math.PI * 2);
      this.ctx.fillStyle = color + '1)';
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = color + '0.8)';
      this.ctx.fill();

      this.ctx.restore();

      // Draw label if provided
      if (marker.label) {
        this.ctx.save();
        this.ctx.font = '11px Consolas';
        this.ctx.fillStyle = 'rgba(224, 244, 255, 0.8)';
        this.ctx.fillText(marker.label, x + 10, y - 10);
        this.ctx.restore();
      }
    });
  },

  /**
   * Project coordinates to canvas position
   */
  project(lat, lon) {
    return this.projection([lon, lat]);
  },

  /**
   * Reset zoom and translation to initial state
   */
  reset() {
    this.zoom = 1;
    this.translateX = 0;
    this.translateY = 0;
    this.setupProjection();
  }
};
