/* ==========================================================================
   ip.js — IPv4 address maths. Pure functions, no DOM.
   --------------------------------------------------------------------------
   Kept free of UI so the logic can be tested directly under Node:
       node test/ip.test.js
   Everything is unsigned 32-bit; JavaScript bitwise operators return signed
   int32, so every result is pushed back through >>> 0.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.IP = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------ parsing */

  function parseIp(str) {
    if (typeof str !== "string") return null;
    var parts = str.trim().split(".");
    if (parts.length !== 4) return null;

    var value = 0;
    for (var i = 0; i < 4; i++) {
      var p = parts[i];
      /* Reject empty, non-numeric, and octets padded like "010" — those are
         a common source of silent misreads (some parsers treat them octal). */
      if (!/^\d{1,3}$/.test(p)) return null;
      if (p.length > 1 && p[0] === "0") return null;
      var n = Number(p);
      if (n > 255) return null;
      value = (value * 256) + n;
    }
    return value >>> 0;
  }

  function ipToStr(value) {
    value = value >>> 0;
    return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join(".");
  }

  /* Accepts "10.0.0.1/24", "10.0.0.1 255.255.255.0", or "10.0.0.1" + prefix. */
  function parseCidr(str) {
    if (typeof str !== "string") return null;
    var s = str.trim();
    var ipPart, maskPart;

    if (s.indexOf("/") > -1) {
      var bits = s.split("/");
      if (bits.length !== 2) return null;
      ipPart = bits[0];
      maskPart = bits[1].trim();
    } else if (/\s/.test(s)) {
      var seg = s.split(/\s+/);
      if (seg.length !== 2) return null;
      ipPart = seg[0];
      maskPart = seg[1];
    } else {
      return null;
    }

    var ip = parseIp(ipPart);
    if (ip === null) return null;

    var prefix;
    if (/^\d{1,2}$/.test(maskPart)) {
      prefix = Number(maskPart);
      if (prefix > 32) return null;
    } else {
      var mask = parseIp(maskPart);
      if (mask === null) return null;
      prefix = prefixFromMask(mask);
      if (prefix === null) return null;
    }
    return { ip: ip, prefix: prefix };
  }

  /* ------------------------------------------------------------ masks */

  function maskFromPrefix(prefix) {
    /* A shift of 32 is taken mod 32 in JS and would return 0xFFFFFFFF, so /0
       has to be handled before the shift rather than after it. */
    if (prefix <= 0) return 0;
    if (prefix >= 32) return 0xFFFFFFFF >>> 0;
    return (0xFFFFFFFF << (32 - prefix)) >>> 0;
  }

  /* Returns null for a non-contiguous mask such as 255.0.255.0. */
  function prefixFromMask(mask) {
    mask = mask >>> 0;
    var ones = 0;
    var seenZero = false;
    for (var i = 31; i >= 0; i--) {
      var bit = (mask >>> i) & 1;
      if (bit === 1) {
        if (seenZero) return null;
        ones++;
      } else {
        seenZero = true;
      }
    }
    return ones;
  }

  function wildcardFromPrefix(prefix) {
    return (~maskFromPrefix(prefix)) >>> 0;
  }

  /* ------------------------------------------------------------ ranges */

  function networkAddress(ip, prefix) {
    return (ip & maskFromPrefix(prefix)) >>> 0;
  }

  function broadcastAddress(ip, prefix) {
    return (networkAddress(ip, prefix) | wildcardFromPrefix(prefix)) >>> 0;
  }

  /* Total addresses in the block, including network and broadcast. */
  function totalAddresses(prefix) {
    return Math.pow(2, 32 - prefix);
  }

  /* Assignable hosts.
     /32 is a single host route; /31 carries two usable addresses for
     point-to-point links under RFC 3021, with no network or broadcast. */
  function usableHosts(prefix) {
    if (prefix >= 32) return 1;
    if (prefix === 31) return 2;
    return totalAddresses(prefix) - 2;
  }

  function firstHost(ip, prefix) {
    var net = networkAddress(ip, prefix);
    if (prefix >= 31) return net;               /* no reserved network address */
    return (net + 1) >>> 0;
  }

  function lastHost(ip, prefix) {
    var bcast = broadcastAddress(ip, prefix);
    if (prefix >= 32) return bcast;
    if (prefix === 31) return bcast;
    return (bcast - 1) >>> 0;
  }

  /* Smallest prefix whose block still holds `hosts` assignable addresses. */
  function prefixForHosts(hosts) {
    if (!isFinite(hosts) || hosts < 1) return null;
    for (var p = 32; p >= 0; p--) {
      if (usableHosts(p) >= hosts) return p;
    }
    return null;
  }

  /* ------------------------------------------------------------ classification */

  function ipClass(ip) {
    var first = (ip >>> 24) & 255;
    if (first < 128) return "A";
    if (first < 192) return "B";
    if (first < 224) return "C";
    if (first < 240) return "D (multicast)";
    return "E (reserved)";
  }

  var SPECIAL = [
    { net: "10.0.0.0", prefix: 8,  label: "Private (RFC 1918)" },
    { net: "172.16.0.0", prefix: 12, label: "Private (RFC 1918)" },
    { net: "192.168.0.0", prefix: 16, label: "Private (RFC 1918)" },
    { net: "127.0.0.0", prefix: 8,  label: "Loopback" },
    { net: "169.254.0.0", prefix: 16, label: "Link-local (APIPA)" },
    { net: "100.64.0.0", prefix: 10, label: "Carrier-grade NAT" },
    { net: "192.0.2.0", prefix: 24, label: "Documentation (TEST-NET-1)" },
    { net: "198.51.100.0", prefix: 24, label: "Documentation (TEST-NET-2)" },
    { net: "203.0.113.0", prefix: 24, label: "Documentation (TEST-NET-3)" },
    { net: "224.0.0.0", prefix: 4, label: "Multicast" },
    { net: "240.0.0.0", prefix: 4, label: "Reserved" },
    { net: "0.0.0.0", prefix: 8, label: "This network" }
  ];

  function scopeOf(ip) {
    for (var i = 0; i < SPECIAL.length; i++) {
      var s = SPECIAL[i];
      var base = parseIp(s.net);
      if (networkAddress(ip, s.prefix) === networkAddress(base, s.prefix)) return s.label;
    }
    return "Public";
  }

  function isPrivate(ip) {
    return /Private/.test(scopeOf(ip));
  }

  function toBinary(ip) {
    ip = ip >>> 0;
    var out = [];
    for (var i = 3; i >= 0; i--) {
      out.push((((ip >>> (i * 8)) & 255) + 256).toString(2).slice(1));
    }
    return out.join(".");
  }

  /* ------------------------------------------------------------ describe */

  function describe(ip, prefix) {
    var net = networkAddress(ip, prefix);
    var bcast = broadcastAddress(ip, prefix);
    return {
      address: ipToStr(ip),
      prefix: prefix,
      mask: ipToStr(maskFromPrefix(prefix)),
      wildcard: ipToStr(wildcardFromPrefix(prefix)),
      network: ipToStr(net),
      broadcast: prefix >= 31 ? "—" : ipToStr(bcast),
      firstHost: ipToStr(firstHost(ip, prefix)),
      lastHost: ipToStr(lastHost(ip, prefix)),
      totalAddresses: totalAddresses(prefix),
      usableHosts: usableHosts(prefix),
      ipClass: ipClass(ip),
      scope: scopeOf(ip),
      binaryAddress: toBinary(ip),
      binaryMask: toBinary(maskFromPrefix(prefix)),
      isNetworkAddress: prefix < 31 && ip === net,
      isBroadcastAddress: prefix < 31 && ip === bcast
    };
  }

  /* ------------------------------------------------------------ split */

  /* Divide a block into equal-sized subnets at a longer prefix. */
  function splitEqual(ip, prefix, newPrefix, limit) {
    if (newPrefix < prefix) return { error: "New prefix must be longer than /" + prefix + "." };
    if (newPrefix > 32) return { error: "Prefix cannot exceed /32." };

    var base = networkAddress(ip, prefix);
    var count = Math.pow(2, newPrefix - prefix);
    var step = Math.pow(2, 32 - newPrefix);
    var cap = limit || 256;

    var rows = [];
    for (var i = 0; i < Math.min(count, cap); i++) {
      var netAddr = (base + i * step) >>> 0;
      rows.push({
        index: i,
        network: ipToStr(netAddr),
        prefix: newPrefix,
        mask: ipToStr(maskFromPrefix(newPrefix)),
        firstHost: ipToStr(firstHost(netAddr, newPrefix)),
        lastHost: ipToStr(lastHost(netAddr, newPrefix)),
        broadcast: newPrefix >= 31 ? "—" : ipToStr(broadcastAddress(netAddr, newPrefix)),
        usableHosts: usableHosts(newPrefix)
      });
    }
    return { count: count, shown: rows.length, truncated: count > rows.length, rows: rows };
  }

  /* ------------------------------------------------------------ VLSM */

  /* Allocate variable-length subnets from one block.
     Requirements are sorted largest first, which keeps every block naturally
     aligned to its own size — allocating smallest first would strand blocks
     on unaligned boundaries and waste address space. */
  function vlsm(ip, prefix, requirements) {
    var base = networkAddress(ip, prefix);
    var limit = (base + totalAddresses(prefix)) >>> 0;
    var capacity = totalAddresses(prefix);

    var items = requirements
      .map(function (r, i) {
        return { name: r.name || "Subnet " + (i + 1), hosts: Number(r.hosts), order: i };
      })
      .filter(function (r) { return isFinite(r.hosts) && r.hosts > 0; });

    if (!items.length) return { error: "Add at least one subnet with a host count." };

    var sorted = items.slice().sort(function (a, b) {
      return b.hosts - a.hosts || a.order - b.order;
    });

    var cursor = base;
    var rows = [];
    var used = 0;

    for (var i = 0; i < sorted.length; i++) {
      var req = sorted[i];
      var p = prefixForHosts(req.hosts);
      if (p === null || p < prefix) {
        return {
          error: '"' + req.name + '" needs ' + req.hosts +
                 " hosts, which does not fit inside a /" + prefix + " block."
        };
      }
      var size = totalAddresses(p);

      /* cursor is already aligned because blocks are allocated big to small */
      if (cursor + size > limit) {
        return {
          error: "Ran out of space in " + ipToStr(base) + "/" + prefix +
                 ' while placing "' + req.name + '" (needs ' + size +
                 " addresses). Total requested exceeds the " + capacity + " available."
        };
      }

      var netAddr = cursor >>> 0;
      rows.push({
        name: req.name,
        needed: req.hosts,
        prefix: p,
        network: ipToStr(netAddr),
        mask: ipToStr(maskFromPrefix(p)),
        firstHost: ipToStr(firstHost(netAddr, p)),
        lastHost: ipToStr(lastHost(netAddr, p)),
        broadcast: p >= 31 ? "—" : ipToStr(broadcastAddress(netAddr, p)),
        usable: usableHosts(p),
        size: size,
        wasted: usableHosts(p) - req.hosts
      });

      used += size;
      cursor = (cursor + size) >>> 0;
    }

    return {
      base: ipToStr(base),
      basePrefix: prefix,
      capacity: capacity,
      used: used,
      remaining: capacity - used,
      utilisation: Math.round((used / capacity) * 1000) / 10,
      nextFree: used < capacity ? ipToStr(cursor) : null,
      rows: rows
    };
  }

  /* ------------------------------------------------------------ exports */
  return {
    parseIp: parseIp,
    ipToStr: ipToStr,
    parseCidr: parseCidr,
    maskFromPrefix: maskFromPrefix,
    prefixFromMask: prefixFromMask,
    wildcardFromPrefix: wildcardFromPrefix,
    networkAddress: networkAddress,
    broadcastAddress: broadcastAddress,
    totalAddresses: totalAddresses,
    usableHosts: usableHosts,
    firstHost: firstHost,
    lastHost: lastHost,
    prefixForHosts: prefixForHosts,
    ipClass: ipClass,
    scopeOf: scopeOf,
    isPrivate: isPrivate,
    toBinary: toBinary,
    describe: describe,
    splitEqual: splitEqual,
    vlsm: vlsm
  };
});
