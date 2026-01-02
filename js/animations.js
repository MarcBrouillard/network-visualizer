// Animation module for ballistic arcs and particles
const Animator = {
  arcs: [],
  particles: [],

  /**
   * Get duration based on speed setting
   */
  getDuration(speed) {
    const durations = {
      slow: 7500,  // 50% slower than before
      medium: 3000,
      fast: 1500
    };
    return durations[speed] || durations.medium;
  },

  /**
   * Create a ballistic arc between two points
   */
  createArc(startLat, startLon, endLat, endLon, hops = [], speed = 'medium') {
    const arc = {
      start: { lat: startLat, lon: startLon },
      end: { lat: endLat, lon: endLon },
      hops: hops,
      progress: 0,
      duration: this.getDuration(speed),
      startTime: Date.now(),
      particles: [],
      active: true
    };

    // Create particles along the arc
    for (let i = 0; i < 20; i++) {
      arc.particles.push({
        offset: Math.random() * 0.1,
        speed: 0.8 + Math.random() * 0.4,
        size: 2 + Math.random() * 3
      });
    }

    this.arcs.push(arc);
    return arc;
  },

  /**
   * Update all animations
   */
  update() {
    const now = Date.now();

    // Update arcs
    this.arcs = this.arcs.filter(arc => {
      if (!arc.active) return false;

      const elapsed = now - arc.startTime;
      arc.progress = Math.min(elapsed / arc.duration, 1);

      if (arc.progress >= 1) {
        arc.active = false;
        return false;
      }

      return true;
    });

    // Update standalone particles
    this.particles = this.particles.filter(particle => {
      particle.life -= 0.02;
      particle.x += particle.vx;
      particle.y += particle.vy;
      return particle.life > 0;
    });
  },

  /**
   * Render all animations on the given canvas context
   */
  render(ctx, projection) {
    this.arcs.forEach(arc => {
      this.renderArc(ctx, projection, arc);
    });

    this.particles.forEach(particle => {
      this.renderParticle(ctx, particle);
    });
  },

  /**
   * Render a single arc
   */
  renderArc(ctx, projection, arc) {
    // Build path points: start -> hops -> end
    const pathPoints = [arc.start];
    if (arc.hops && arc.hops.length > 0) {
      pathPoints.push(...arc.hops);
    }
    pathPoints.push(arc.end);

    // Convert all points to screen coordinates
    const screenPoints = pathPoints
      .map(p => projection([p.lon, p.lat]))
      .filter(p => p !== null);

    if (screenPoints.length < 2) return;

    ctx.save();

    // Draw the path through all hops
    ctx.beginPath();
    ctx.moveTo(screenPoints[0][0], screenPoints[0][1]);

    // Draw curved segments between consecutive points
    for (let i = 0; i < screenPoints.length - 1; i++) {
      const p1 = screenPoints[i];
      const p2 = screenPoints[i + 1];

      // Calculate control point for curved segment
      const midX = (p1[0] + p2[0]) / 2;
      const midY = (p1[1] + p2[1]) / 2;

      // Elevate the segment
      const dx = p2[0] - p1[0];
      const dy = p2[1] - p1[1];
      const distance = Math.sqrt(dx * dx + dy * dy);
      const elevation = Math.min(distance * 0.2, 50); // Limit elevation

      // Perpendicular offset for arc
      const angle = Math.atan2(dy, dx) + Math.PI / 2;
      const ctrlX = midX + Math.cos(angle) * elevation;
      const ctrlY = midY + Math.sin(angle) * elevation;

      ctx.quadraticCurveTo(ctrlX, ctrlY, p2[0], p2[1]);
    }

    // Create gradient from origin (red) to destination (cyan)
    const gradient = ctx.createLinearGradient(
      screenPoints[0][0], screenPoints[0][1],
      screenPoints[screenPoints.length - 1][0], screenPoints[screenPoints.length - 1][1]
    );
    gradient.addColorStop(0, 'rgba(255, 0, 85, 0.6)');
    gradient.addColorStop(0.5, 'rgba(255, 136, 0, 0.6)');
    gradient.addColorStop(1, 'rgba(0, 217, 255, 0.6)');

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0, 217, 255, 0.5)';
    ctx.stroke();

    ctx.restore();

    // Draw hop markers
    if (arc.hops && arc.hops.length > 0) {
      arc.hops.forEach((hop, index) => {
        const hopPoint = projection([hop.lon, hop.lat]);
        if (!hopPoint) return;

        const hopProgress = (index + 1) / (pathPoints.length - 1);

        if (arc.progress >= hopProgress) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(hopPoint[0], hopPoint[1], 3, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 255, 136, 0.8)';
          ctx.shadowBlur = 8;
          ctx.shadowColor = 'rgba(0, 255, 136, 0.6)';
          ctx.fill();
          ctx.restore();
        }
      });
    }

    // Draw animated particles along the path
    arc.particles.forEach(particle => {
      let t = (arc.progress + particle.offset) * particle.speed;
      t = Math.min(t, 1);

      if (t > 0 && t < 1) {
        // Calculate which segment the particle is on
        const totalSegments = screenPoints.length - 1;
        const segmentFloat = t * totalSegments;
        const segmentIndex = Math.floor(segmentFloat);
        const segmentT = segmentFloat - segmentIndex;

        if (segmentIndex >= totalSegments) {
          return;
        }

        const p1 = screenPoints[segmentIndex];
        const p2 = screenPoints[Math.min(segmentIndex + 1, screenPoints.length - 1)];

        // Calculate control point for this segment
        const midX = (p1[0] + p2[0]) / 2;
        const midY = (p1[1] + p2[1]) / 2;
        const dx = p2[0] - p1[0];
        const dy = p2[1] - p1[1];
        const distance = Math.sqrt(dx * dx + dy * dy);
        const elevation = Math.min(distance * 0.2, 50);
        const angle = Math.atan2(dy, dx) + Math.PI / 2;
        const ctrlX = midX + Math.cos(angle) * elevation;
        const ctrlY = midY + Math.sin(angle) * elevation;

        // Calculate position on quadratic bezier curve for this segment
        const x = Math.pow(1 - segmentT, 2) * p1[0] +
                  2 * (1 - segmentT) * segmentT * ctrlX +
                  Math.pow(segmentT, 2) * p2[0];

        const y = Math.pow(1 - segmentT, 2) * p1[1] +
                  2 * (1 - segmentT) * segmentT * ctrlY +
                  Math.pow(segmentT, 2) * p2[1];

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, particle.size, 0, Math.PI * 2);

        // Color gradient based on position
        let color;
        if (t < 0.5) {
          color = `rgba(255, ${Math.floor(t * 272)}, 85, ${1 - t})`;
        } else {
          color = `rgba(${Math.floor((1 - t) * 255)}, 217, 255, ${1 - t})`;
        }

        ctx.fillStyle = color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = color;
        ctx.fill();
        ctx.restore();
      }
    });

    // Draw impact flash at destination
    if (arc.progress > 0.9 && screenPoints.length > 0) {
      const flashIntensity = (arc.progress - 0.9) / 0.1;
      const flashRadius = 20 * flashIntensity;
      const destPoint = screenPoints[screenPoints.length - 1];

      ctx.save();
      ctx.beginPath();
      ctx.arc(destPoint[0], destPoint[1], flashRadius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0, 217, 255, ${0.5 * (1 - flashIntensity)})`;
      ctx.shadowBlur = 30;
      ctx.shadowColor = 'rgba(0, 217, 255, 0.8)';
      ctx.fill();
      ctx.restore();
    }
  },

  /**
   * Render a particle
   */
  renderParticle(ctx, particle) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 217, 255, ${particle.life})`;
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0, 217, 255, 0.5)';
    ctx.fill();
    ctx.restore();
  },

  /**
   * Create explosion particles at a location
   */
  createExplosion(x, y, count = 20) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = 2 + Math.random() * 3;

      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1 + Math.random() * 2,
        life: 1
      });
    }
  },

  /**
   * Clear all animations
   */
  clear() {
    this.arcs = [];
    this.particles = [];
  }
};
