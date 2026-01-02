// Traceroute module
const Traceroute = {
  /**
   * Execute traceroute to target IP
   */
  async trace(targetIP) {
    try {
      // Call the Electron IPC handler to run traceroute
      const hops = await window.electronAPI.traceroute(targetIP);

      if (!hops || hops.length === 0) {
        console.warn('Traceroute returned no hops, using direct path');
        return [];
      }

      // Process and geolocate each hop
      const processedHops = await this.processHops(hops);

      return processedHops;
    } catch (error) {
      console.error('Traceroute error:', error);
      return [];
    }
  },

  /**
   * Process hop data and geolocate each hop
   */
  async processHops(hops) {
    const processed = [];

    for (const hop of hops) {
      // Extract IP address from hop data
      const ip = this.extractIP(hop);

      if (!ip || ip === '*') {
        // Skip unknown hops
        continue;
      }

      // Geolocate the hop
      const location = await GeoLocation.lookup(ip);

      if (location && location.lat && location.lon) {
        processed.push({
          hop: hop.hop || processed.length + 1,
          ip: ip,
          lat: location.lat,
          lon: location.lon,
          city: location.city,
          country: location.country,
          rtt: hop.rtt || hop.rtt1 || 0
        });
      }
    }

    return processed;
  },

  /**
   * Extract IP address from hop data
   */
  extractIP(hop) {
    // Handle different hop data formats
    if (typeof hop === 'string') {
      const ipMatch = hop.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
      return ipMatch ? ipMatch[1] : null;
    }

    if (hop.ip) {
      return hop.ip;
    }

    if (hop.name && hop.name !== '*') {
      const ipMatch = hop.name.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
      return ipMatch ? ipMatch[1] : null;
    }

    return null;
  },

  /**
   * Calculate total path distance through all hops
   */
  calculatePathDistance(hops) {
    if (!hops || hops.length === 0) return 0;

    let totalDistance = 0;

    for (let i = 0; i < hops.length - 1; i++) {
      const hop1 = hops[i];
      const hop2 = hops[i + 1];

      const distance = GeoLocation.calculateDistance(
        hop1.lat,
        hop1.lon,
        hop2.lat,
        hop2.lon
      );

      totalDistance += distance;
    }

    return totalDistance;
  },

  /**
   * Format hop information for display
   */
  formatHop(hop) {
    const location = hop.city && hop.country
      ? `${hop.city}, ${hop.country}`
      : hop.country || 'Unknown';

    const rtt = hop.rtt ? `${hop.rtt}ms` : '-';

    return `Hop ${hop.hop}: ${hop.ip} (${location}) - ${rtt}`;
  }
};
