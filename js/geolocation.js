// Geolocation module for IP address lookup
const GeoLocation = {
  cache: new Map(),

  /**
   * Validate IP address format
   */
  validateIP(ip) {
    const ipv4Pattern = /^(\d{1,3}\.){3}\d{1,3}$/;
    const ipv6Pattern = /^([0-9a-fA-F]{0,4}:){7}[0-9a-fA-F]{0,4}$/;

    if (ipv4Pattern.test(ip)) {
      const parts = ip.split('.');
      return parts.every(part => parseInt(part) >= 0 && parseInt(part) <= 255);
    }

    return ipv6Pattern.test(ip);
  },

  /**
   * Validate domain name format
   */
  validateDomain(domain) {
    // Basic domain validation pattern
    const domainPattern = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;
    return domainPattern.test(domain);
  },

  /**
   * Validate input (accepts both IP addresses and domain names)
   */
  validateInput(input) {
    return this.validateIP(input) || this.validateDomain(input);
  },

  /**
   * Resolve domain name to IP address
   */
  async resolveDomain(domain) {
    try {
      const ip = await window.electronAPI.resolveDNS(domain);
      return ip;
    } catch (error) {
      console.error('DNS resolution error:', error);
      return null;
    }
  },

  /**
   * Check if IP is a private/internal address
   */
  isPrivateIP(ip) {
    const parts = ip.split('.').map(Number);

    // Check for invalid format
    if (parts.length !== 4 || parts.some(isNaN)) {
      return true;
    }

    // 10.0.0.0 - 10.255.255.255
    if (parts[0] === 10) return true;

    // 172.16.0.0 - 172.31.255.255
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;

    // 192.168.0.0 - 192.168.255.255
    if (parts[0] === 192 && parts[1] === 168) return true;

    // 127.0.0.0 - 127.255.255.255 (localhost)
    if (parts[0] === 127) return true;

    // 169.254.0.0 - 169.254.255.255 (link-local)
    if (parts[0] === 169 && parts[1] === 254) return true;

    return false;
  },

  /**
   * Get geolocation data for an IP address
   * Uses free API (ip-api.com) - no key required
   */
  async lookup(ip) {
    // Skip private/internal IPs
    if (this.isPrivateIP(ip)) {
      console.log(`Skipping private IP: ${ip}`);
      return null;
    }

    // Check cache first
    if (this.cache.has(ip)) {
      return this.cache.get(ip);
    }

    try {
      // Use ip-api.com free tier (no key required, 45 requests/minute)
      const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,message,country,countryCode,region,regionName,city,lat,lon,timezone,isp,org,as,query`);
      const data = await response.json();

      if (data.status === 'fail') {
        console.warn(`Geolocation failed for ${ip}: ${data.message}`);
        return null;
      }

      const result = {
        ip: data.query,
        lat: data.lat,
        lon: data.lon,
        city: data.city,
        region: data.regionName,
        country: data.country,
        countryCode: data.countryCode,
        isp: data.isp,
        org: data.org,
        timezone: data.timezone
      };

      // Cache the result
      this.cache.set(ip, result);
      return result;
    } catch (error) {
      console.error(`Geolocation error for ${ip}:`, error);
      return null;
    }
  },

  /**
   * Get user's own location based on their IP
   */
  async getOwnLocation() {
    try {
      // Get own IP first
      const ipResponse = await fetch('https://api.ipify.org?format=json');
      const ipData = await ipResponse.json();
      const ownIP = ipData.ip;

      // Then geolocate it
      return await this.lookup(ownIP);
    } catch (error) {
      console.error('Error getting own location:', error);
      // Default to a location (e.g., New York)
      return {
        ip: 'unknown',
        lat: 40.7128,
        lon: -74.0060,
        city: 'New York',
        country: 'United States',
        countryCode: 'US'
      };
    }
  },

  /**
   * Calculate distance between two coordinates (in km)
   * Using Haversine formula
   */
  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of the Earth in km
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return Math.round(distance);
  },

  toRadians(degrees) {
    return degrees * (Math.PI / 180);
  },

  /**
   * Format location for display
   */
  formatLocation(locationData) {
    if (!locationData) return 'Unknown';

    const parts = [];
    if (locationData.city && locationData.city !== 'Unknown') {
      parts.push(locationData.city);
    }
    if (locationData.region && locationData.region !== 'Unknown') {
      parts.push(locationData.region);
    }
    if (locationData.country && locationData.country !== 'Unknown') {
      parts.push(locationData.country);
    }

    return parts.length > 0 ? parts.join(', ') : 'Unknown';
  }
};
