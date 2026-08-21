/* ==========================================================================
   app.js — UI for the subnet / VLSM calculator.
   All arithmetic lives in ip.js; this file only reads inputs and draws
   results. Every value that reaches the DOM goes in as text, never markup.
   ========================================================================== */

(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function toast(msg) {
    var root = $("toasts");
    var t = el("div", "toast", msg);
    root.appendChild(t);
    setTimeout(function () {
      t.classList.add("out");
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 220);
    }, 2200);
  }

  function showError(mount, title, message) {
    clear(mount);
    var box = el("div", "alert");
    var inner = el("div");
    inner.appendChild(el("b", null, title));
    inner.appendChild(el("p", null, message));
    box.appendChild(inner);
    mount.appendChild(box);
  }

  function kvRow(label, value, big) {
    var row = el("div", "kv-row");
    row.appendChild(el("dt", null, label));
    row.appendChild(el("dd", big ? "big" : null, String(value)));
    return row;
  }

  function card(title, tail) {
    var c = el("div", "card");
    var hd = el("div", "card-hd");
    hd.appendChild(document.createTextNode(title));
    if (tail) hd.appendChild(el("span", "tail", tail));
    c.appendChild(hd);
    var bd = el("div", "card-bd");
    c.appendChild(bd);
    return { card: c, body: bd };
  }

  function table(headers) {
    var scroll = el("div", "scroll");
    var t = el("table");
    var thead = el("thead");
    var tr = el("tr");
    headers.forEach(function (h) { tr.appendChild(el("th", null, h)); });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tbody = el("tbody");
    t.appendChild(tbody);
    scroll.appendChild(t);
    return { scroll: scroll, body: tbody };
  }

  function fmt(n) { return Number(n).toLocaleString("en-US"); }

  /* ====================================================== tabs */

  var tabs = $("tabs");
  tabs.addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-tab]");
    if (!b) return;
    var name = b.getAttribute("data-tab");
    Array.prototype.forEach.call(tabs.querySelectorAll("button"), function (x) {
      x.classList.toggle("on", x === b);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".panelset"), function (p) {
      p.classList.toggle("on", p.id === "tab-" + name);
    });
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
  });

  function openTabFromHash() {
    var name = (location.hash || "").replace("#", "");
    var b = tabs.querySelector('button[data-tab="' + name + '"]');
    if (b) b.click();
  }

  /* ====================================================== subnet */

  function renderSubnet() {
    var out = $("sOut");
    var err = $("sError");
    var input = $("sIp");
    clear(err);
    clear(out);

    var raw = input.value.trim();
    var parsed = IP.parseCidr(raw);

    if (!parsed) {
      input.classList.add("bad");
      showError(err, "Cannot read that address",
        'Use something like "192.168.1.130/26" or "192.168.1.130 255.255.255.192". ' +
        "Octets must be 0-255, and a dotted mask has to be contiguous.");
      return;
    }
    input.classList.remove("bad");

    var d = IP.describe(parsed.ip, parsed.prefix);

    /* ---- headline numbers ---- */
    var sum = el("div", "summary");
    function box(label, value, small) {
      var b = el("div", "stat-box");
      b.appendChild(el("div", "l", label));
      var v = el("div", "v");
      v.appendChild(document.createTextNode(value));
      if (small) v.appendChild(el("small", null, " " + small));
      b.appendChild(v);
      return b;
    }
    sum.appendChild(box("Usable hosts", fmt(d.usableHosts)));
    sum.appendChild(box("Total addresses", fmt(d.totalAddresses)));
    sum.appendChild(box("Prefix", "/" + d.prefix));
    sum.appendChild(box("Class", d.ipClass.split(" ")[0]));
    out.appendChild(sum);

    /* ---- detail ---- */
    var c = card("Range", d.network + "/" + d.prefix);
    var kv = el("dl", "kv");
    kv.appendChild(kvRow("Network", d.network, true));
    kv.appendChild(kvRow("Broadcast", d.broadcast, true));
    kv.appendChild(kvRow("First host", d.firstHost));
    kv.appendChild(kvRow("Last host", d.lastHost));
    kv.appendChild(kvRow("Subnet mask", d.mask));
    kv.appendChild(kvRow("Wildcard", d.wildcard));
    kv.appendChild(kvRow("Address", d.address));
    kv.appendChild(kvRow("Scope", d.scope));
    c.body.appendChild(kv);

    /* notes that matter in practice */
    if (d.isNetworkAddress) {
      var n1 = el("div", "alert warn");
      var i1 = el("div");
      i1.appendChild(el("b", null, "This is the network address"));
      i1.appendChild(el("p", null, "It identifies the subnet itself and cannot be assigned to a host."));
      n1.appendChild(i1);
      c.body.appendChild(n1);
    }
    if (d.isBroadcastAddress) {
      var n2 = el("div", "alert warn");
      var i2 = el("div");
      i2.appendChild(el("b", null, "This is the broadcast address"));
      i2.appendChild(el("p", null, "Traffic sent here reaches every host on the subnet; it cannot be assigned."));
      n2.appendChild(i2);
      c.body.appendChild(n2);
    }
    if (d.prefix === 31) {
      var n3 = el("div", "alert warn");
      var i3 = el("div");
      i3.appendChild(el("b", null, "Point-to-point /31"));
      i3.appendChild(el("p", null, "Under RFC 3021 a /31 has no network or broadcast address — both addresses are usable."));
      n3.appendChild(i3);
      c.body.appendChild(n3);
    }
    if (d.prefix === 32) {
      var n4 = el("div", "alert warn");
      var i4 = el("div");
      i4.appendChild(el("b", null, "Single host route"));
      i4.appendChild(el("p", null, "A /32 describes exactly one address — a host route, loopback, or single-host ACL match."));
      n4.appendChild(i4);
      c.body.appendChild(n4);
    }
    out.appendChild(c.card);

    /* ---- binary, split at the prefix boundary ---- */
    var b = card("Binary", "network / host bits");
    var line = el("div", "binary");
    var bits = d.binaryAddress.replace(/\./g, "");
    var netBits = bits.slice(0, d.prefix);
    var hostBits = bits.slice(d.prefix);

    function dot(str, offset) {
      /* re-insert the octet dots at the right places */
      var out = "";
      for (var i = 0; i < str.length; i++) {
        var abs = offset + i;
        if (abs > 0 && abs % 8 === 0) out += ".";
        out += str[i];
      }
      return out;
    }
    var sNet = el("span", "net", dot(netBits, 0));
    var sHost = el("span", "host", dot(hostBits, d.prefix));
    line.appendChild(sNet);
    line.appendChild(sHost);
    b.body.appendChild(line);

    var legend = el("div", "binary-legend");
    var l1 = el("span");
    var i5 = el("i"); i5.style.background = "var(--amber)";
    l1.appendChild(i5); l1.appendChild(document.createTextNode(d.prefix + " network bits"));
    var l2 = el("span");
    var i6 = el("i"); i6.style.background = "var(--data)";
    l2.appendChild(i6); l2.appendChild(document.createTextNode((32 - d.prefix) + " host bits"));
    legend.appendChild(l1); legend.appendChild(l2);
    b.body.appendChild(legend);

    var maskLine = el("div", "binary");
    maskLine.appendChild(el("span", "dim", d.binaryMask));
    b.body.appendChild(maskLine);
    b.body.appendChild(el("div", "binary-legend", "subnet mask in binary"));

    out.appendChild(b.card);

    /* ---- copyable summary ---- */
    var copyBtn = el("button", "btn btn-sm", "Copy summary");
    copyBtn.addEventListener("click", function () {
      var text = [
        "Address:    " + d.address + "/" + d.prefix,
        "Netmask:    " + d.mask,
        "Wildcard:   " + d.wildcard,
        "Network:    " + d.network,
        "Broadcast:  " + d.broadcast,
        "Host range: " + d.firstHost + " - " + d.lastHost,
        "Hosts:      " + d.usableHosts,
        "Scope:      " + d.scope
      ].join("\n");
      copyText(text, "Summary copied");
    });
    var wrapBtn = el("div", "btn-row");
    wrapBtn.appendChild(copyBtn);
    out.appendChild(wrapBtn);
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:absolute;left:-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? okMsg : "Could not copy — select the text manually");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else {
      fallback();
    }
  }

  $("sGo").addEventListener("click", renderSubnet);
  $("sIp").addEventListener("keydown", function (e) { if (e.key === "Enter") renderSubnet(); });
  $("sPresets").addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-v]");
    if (!b) return;
    $("sIp").value = b.getAttribute("data-v");
    renderSubnet();
  });

  /* ====================================================== VLSM */

  var vRows = $("vRows");

  function addReq(name, hosts) {
    var row = el("div", "req");

    var n = el("input", "input");
    n.type = "text";
    n.placeholder = "Name, e.g. Sales";
    n.value = name || "";

    var h = el("input", "input hosts");
    h.type = "number";
    h.min = "1";
    h.placeholder = "Hosts";
    if (hosts !== undefined) h.value = hosts;

    var del = el("button", "del");
    del.setAttribute("aria-label", "Remove subnet");
    del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    del.addEventListener("click", function () {
      row.remove();
      updateCount();
    });

    row.appendChild(n);
    row.appendChild(h);
    row.appendChild(del);
    vRows.appendChild(row);
    updateCount();
    return row;
  }

  function updateCount() {
    var n = vRows.querySelectorAll(".req").length;
    $("vCount").textContent = n + (n === 1 ? " subnet" : " subnets");
  }

  function readReqs() {
    return Array.prototype.map.call(vRows.querySelectorAll(".req"), function (r) {
      var inputs = r.querySelectorAll("input");
      return { name: inputs[0].value.trim(), hosts: inputs[1].value };
    }).filter(function (r) { return r.hosts !== "" && Number(r.hosts) > 0; });
  }

  function renderVlsm() {
    var out = $("vOut");
    var err = $("vError");
    clear(out);
    clear(err);

    var base = IP.parseCidr($("vBase").value);
    if (!base) {
      $("vBase").classList.add("bad");
      showError(err, "Cannot read the base network", 'Use something like "192.168.1.0/24".');
      return;
    }
    $("vBase").classList.remove("bad");

    var reqs = readReqs();
    var result = IP.vlsm(base.ip, base.prefix, reqs);

    if (result.error) {
      showError(err, "Cannot allocate", result.error);
      return;
    }

    /* ---- summary ---- */
    var sum = el("div", "summary");
    function box(label, value, small) {
      var b = el("div", "stat-box");
      b.appendChild(el("div", "l", label));
      var v = el("div", "v");
      v.appendChild(document.createTextNode(value));
      if (small) v.appendChild(el("small", null, " " + small));
      b.appendChild(v);
      return b;
    }
    sum.appendChild(box("Subnets", result.rows.length));
    sum.appendChild(box("Addresses used", fmt(result.used)));
    sum.appendChild(box("Remaining", fmt(result.remaining)));
    sum.appendChild(box("Utilisation", result.utilisation, "%"));
    out.appendChild(sum);

    var c = card("Allocation", result.base + "/" + result.basePrefix);

    var t = table(["Subnet", "Needed", "CIDR", "Mask", "Host range", "Broadcast", "Usable", "Spare"]);
    result.rows.forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("td", "hl", r.name));
      tr.appendChild(el("td", null, fmt(r.needed)));
      tr.appendChild(el("td", "ok", r.network + "/" + r.prefix));
      tr.appendChild(el("td", "dim", r.mask));
      tr.appendChild(el("td", null, r.firstHost + " – " + r.lastHost));
      tr.appendChild(el("td", "dim", r.broadcast));
      tr.appendChild(el("td", null, fmt(r.usable)));
      tr.appendChild(el("td", r.wasted > 0 ? "wasted" : "dim", fmt(r.wasted)));
      t.body.appendChild(tr);
    });
    c.body.style.padding = "0";
    c.body.appendChild(t.scroll);
    out.appendChild(c.card);

    /* ---- utilisation + leftover ---- */
    var f = card("Space", result.nextFree ? "next free " + result.nextFree : "fully allocated");
    var meter = el("div", "meter");
    var fill = el("i");
    fill.style.width = Math.min(100, result.utilisation) + "%";
    meter.appendChild(fill);
    f.body.appendChild(meter);

    var kv = el("dl", "kv");
    kv.appendChild(kvRow("Block capacity", fmt(result.capacity) + " addresses"));
    kv.appendChild(kvRow("Allocated", fmt(result.used) + " addresses"));
    kv.appendChild(kvRow("Remaining", fmt(result.remaining) + " addresses"));
    kv.appendChild(kvRow("Next free", result.nextFree || "—"));
    f.body.appendChild(kv);
    out.appendChild(f.card);

    var copyBtn = el("button", "btn btn-sm", "Copy allocation table");
    copyBtn.addEventListener("click", function () {
      var lines = result.rows.map(function (r) {
        return [r.name, r.needed, r.network + "/" + r.prefix, r.mask,
                r.firstHost + " - " + r.lastHost, r.broadcast, r.usable, r.wasted].join("\t");
      });
      copyText(["Subnet\tNeeded\tCIDR\tMask\tHost range\tBroadcast\tUsable\tSpare"]
        .concat(lines).join("\n"), "Table copied");
    });
    var wrapBtn = el("div", "btn-row");
    wrapBtn.appendChild(copyBtn);
    out.appendChild(wrapBtn);
  }

  $("vAdd").addEventListener("click", function () { addReq(""); });
  $("vGo").addEventListener("click", renderVlsm);
  $("vExample").addEventListener("click", function () {
    clear(vRows);
    $("vBase").value = "192.168.1.0/24";
    addReq("Sales", 100);
    addReq("Engineering", 50);
    addReq("Ops", 25);
    addReq("Router link", 2);
    renderVlsm();
  });

  /* ====================================================== split */

  (function fillPrefixes() {
    var sel = $("pNew");
    for (var p = 1; p <= 32; p++) {
      var o = el("option", null, "/" + p + "  ·  " + fmt(IP.usableHosts(p)) + " hosts each");
      o.value = String(p);
      if (p === 26) o.selected = true;
      sel.appendChild(o);
    }
  })();

  function renderSplit() {
    var out = $("pOut");
    var err = $("pError");
    clear(out);
    clear(err);

    var base = IP.parseCidr($("pBase").value);
    if (!base) {
      $("pBase").classList.add("bad");
      showError(err, "Cannot read the network", 'Use something like "192.168.1.0/24".');
      return;
    }
    $("pBase").classList.remove("bad");

    var newPrefix = Number($("pNew").value);
    var res = IP.splitEqual(base.ip, base.prefix, newPrefix, 512);

    if (res.error) {
      showError(err, "Cannot split", res.error);
      return;
    }

    var sum = el("div", "summary");
    function box(label, value) {
      var b = el("div", "stat-box");
      b.appendChild(el("div", "l", label));
      b.appendChild(el("div", "v", String(value)));
      return b;
    }
    sum.appendChild(box("Subnets", fmt(res.count)));
    sum.appendChild(box("Hosts each", fmt(IP.usableHosts(newPrefix))));
    sum.appendChild(box("New prefix", "/" + newPrefix));
    out.appendChild(sum);

    var c = card("Subnets", IP.ipToStr(IP.networkAddress(base.ip, base.prefix)) + "/" + base.prefix +
                 " → /" + newPrefix);
    var t = table(["#", "Network", "Mask", "Host range", "Broadcast", "Hosts"]);
    res.rows.forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("td", "dim", String(r.index + 1)));
      tr.appendChild(el("td", "hl", r.network + "/" + r.prefix));
      tr.appendChild(el("td", "dim", r.mask));
      tr.appendChild(el("td", null, r.firstHost + " – " + r.lastHost));
      tr.appendChild(el("td", "dim", r.broadcast));
      tr.appendChild(el("td", null, fmt(r.usableHosts)));
      t.body.appendChild(tr);
    });
    c.body.style.padding = "0";
    c.body.appendChild(t.scroll);
    out.appendChild(c.card);

    if (res.truncated) {
      var note = el("div", "alert warn");
      var inner = el("div");
      inner.appendChild(el("b", null, "List truncated"));
      inner.appendChild(el("p", null,
        "That split produces " + fmt(res.count) + " subnets. Showing the first " +
        fmt(res.shown) + " so the page stays usable."));
      note.appendChild(inner);
      out.appendChild(note);
    }
  }

  $("pGo").addEventListener("click", renderSplit);

  /* ====================================================== reference */

  (function fillReference() {
    var body = $("refBody");
    for (var p = 0; p <= 32; p++) {
      var tr = el("tr");
      tr.appendChild(el("td", "hl", "/" + p));
      tr.appendChild(el("td", null, IP.ipToStr(IP.maskFromPrefix(p))));
      tr.appendChild(el("td", "dim", IP.ipToStr(IP.wildcardFromPrefix(p))));
      tr.appendChild(el("td", null, fmt(IP.totalAddresses(p))));
      var note = p === 31 ? " (RFC 3021)" : p === 32 ? " (host route)" : "";
      tr.appendChild(el("td", "ok", fmt(IP.usableHosts(p)) + note));
      body.appendChild(tr);
    }
  })();

  /* ====================================================== init */

  $("year").textContent = new Date().getFullYear();
  addReq("Sales", 100);
  addReq("Engineering", 50);
  addReq("Ops", 25);
  addReq("Router link", 2);
  renderSubnet();
  renderVlsm();
  renderSplit();
  openTabFromHash();
})();
