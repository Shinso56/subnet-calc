/* ==========================================================================
   ip.test.js — assertions for the IPv4 maths. Run with:  node test/ip.test.js
   No framework: this has to stay runnable by anyone who clones the repo.
   ========================================================================== */

"use strict";

var IP = require("../js/ip.js");

var passed = 0;
var failed = [];

function eq(actual, expected, label) {
  var a = JSON.stringify(actual);
  var e = JSON.stringify(expected);
  if (a === e) passed++;
  else failed.push(label + "\n      expected " + e + "\n      got      " + a);
}

/* ---------------------------------------------------------- parsing */

eq(IP.parseIp("0.0.0.0"), 0, "parse 0.0.0.0");
eq(IP.parseIp("255.255.255.255"), 4294967295, "parse broadcast");
eq(IP.parseIp("192.168.1.1"), 3232235777, "parse 192.168.1.1");
eq(IP.parseIp("256.1.1.1"), null, "reject octet > 255");
eq(IP.parseIp("1.2.3"), null, "reject 3 octets");
eq(IP.parseIp("1.2.3.4.5"), null, "reject 5 octets");
eq(IP.parseIp("10.0.0.01"), null, "reject zero-padded octet");
eq(IP.parseIp("10.0.0.-1"), null, "reject negative octet");
eq(IP.parseIp("a.b.c.d"), null, "reject non-numeric");
eq(IP.parseIp(""), null, "reject empty");

eq(IP.ipToStr(3232235777), "192.168.1.1", "ipToStr round trip");
eq(IP.ipToStr(IP.parseIp("8.8.8.8")), "8.8.8.8", "round trip 8.8.8.8");

/* high addresses must not go negative through the sign bit */
eq(IP.ipToStr(IP.parseIp("255.255.255.254")), "255.255.255.254", "no sign-bit overflow");

/* ---------------------------------------------------------- cidr */

eq(IP.parseCidr("192.168.1.10/24"), { ip: 3232235786, prefix: 24 }, "parse slash notation");
eq(IP.parseCidr("192.168.1.10 255.255.255.0"), { ip: 3232235786, prefix: 24 }, "parse space + dotted mask");
eq(IP.parseCidr("192.168.1.10/33"), null, "reject /33");
eq(IP.parseCidr("192.168.1.10"), null, "reject bare address");
eq(IP.parseCidr("192.168.1.10/255.0.255.0"), null, "reject non-contiguous dotted mask");

/* ---------------------------------------------------------- masks */

eq(IP.ipToStr(IP.maskFromPrefix(0)), "0.0.0.0", "/0 mask (shift-by-32 guard)");
eq(IP.ipToStr(IP.maskFromPrefix(8)), "255.0.0.0", "/8 mask");
eq(IP.ipToStr(IP.maskFromPrefix(24)), "255.255.255.0", "/24 mask");
eq(IP.ipToStr(IP.maskFromPrefix(26)), "255.255.255.192", "/26 mask");
eq(IP.ipToStr(IP.maskFromPrefix(32)), "255.255.255.255", "/32 mask");

eq(IP.prefixFromMask(IP.parseIp("255.255.255.0")), 24, "prefix from /24 mask");
eq(IP.prefixFromMask(IP.parseIp("255.255.255.252")), 30, "prefix from /30 mask");
eq(IP.prefixFromMask(IP.parseIp("0.0.0.0")), 0, "prefix from /0 mask");
eq(IP.prefixFromMask(IP.parseIp("255.0.255.0")), null, "reject non-contiguous mask");
eq(IP.prefixFromMask(IP.parseIp("255.255.255.1")), null, "reject trailing-one mask");

eq(IP.ipToStr(IP.wildcardFromPrefix(24)), "0.0.0.255", "wildcard for /24");
eq(IP.ipToStr(IP.wildcardFromPrefix(30)), "0.0.0.3", "wildcard for /30");

/* ---------------------------------------------------------- ranges */

var c = IP.parseCidr("192.168.1.130/26");
eq(IP.ipToStr(IP.networkAddress(c.ip, c.prefix)), "192.168.1.128", "network of .130/26");
eq(IP.ipToStr(IP.broadcastAddress(c.ip, c.prefix)), "192.168.1.191", "broadcast of .130/26");
eq(IP.ipToStr(IP.firstHost(c.ip, c.prefix)), "192.168.1.129", "first host of .130/26");
eq(IP.ipToStr(IP.lastHost(c.ip, c.prefix)), "192.168.1.190", "last host of .130/26");
eq(IP.usableHosts(26), 62, "/26 usable hosts");

eq(IP.usableHosts(24), 254, "/24 usable hosts");
eq(IP.usableHosts(30), 2, "/30 usable hosts");
eq(IP.usableHosts(31), 2, "/31 usable hosts (RFC 3021)");
eq(IP.usableHosts(32), 1, "/32 single host");
eq(IP.usableHosts(8), 16777214, "/8 usable hosts");
eq(IP.totalAddresses(0), 4294967296, "/0 total addresses");

/* /31 has no network or broadcast reserved */
var p31 = IP.parseCidr("10.0.0.0/31");
eq(IP.ipToStr(IP.firstHost(p31.ip, 31)), "10.0.0.0", "/31 first host is the network address");
eq(IP.ipToStr(IP.lastHost(p31.ip, 31)), "10.0.0.1", "/31 last host");

/* whole-internet edge case */
eq(IP.ipToStr(IP.networkAddress(IP.parseIp("8.8.8.8"), 0)), "0.0.0.0", "/0 network");
eq(IP.ipToStr(IP.broadcastAddress(IP.parseIp("8.8.8.8"), 0)), "255.255.255.255", "/0 broadcast");

/* ---------------------------------------------------------- prefixForHosts */

eq(IP.prefixForHosts(1), 32, "1 host is a /32 host route");
eq(IP.prefixForHosts(2), 31, "2 hosts fit a /31 point-to-point link");
eq(IP.prefixForHosts(3), 29, "3 hosts need a /29, since a /30 holds only 2");
eq(IP.prefixForHosts(6), 29, "6 hosts fit a /29");
eq(IP.prefixForHosts(50), 26, "50 hosts fit a /26");
eq(IP.prefixForHosts(62), 26, "62 hosts fit a /26 exactly");
eq(IP.prefixForHosts(63), 25, "63 hosts spill into a /25");
eq(IP.prefixForHosts(254), 24, "254 hosts fit a /24 exactly");
eq(IP.prefixForHosts(255), 23, "255 hosts spill into a /23");

/* ---------------------------------------------------------- classification */

eq(IP.ipClass(IP.parseIp("10.0.0.1")), "A", "class A");
eq(IP.ipClass(IP.parseIp("172.16.0.1")), "B", "class B");
eq(IP.ipClass(IP.parseIp("192.168.0.1")), "C", "class C");
eq(IP.ipClass(IP.parseIp("224.0.0.1")), "D (multicast)", "class D");
eq(IP.ipClass(IP.parseIp("250.0.0.1")), "E (reserved)", "class E");

eq(IP.scopeOf(IP.parseIp("10.1.2.3")), "Private (RFC 1918)", "10/8 is private");
eq(IP.scopeOf(IP.parseIp("172.16.5.5")), "Private (RFC 1918)", "172.16/12 is private");
eq(IP.scopeOf(IP.parseIp("172.32.5.5")), "Public", "172.32 is outside the private range");
eq(IP.scopeOf(IP.parseIp("192.168.9.9")), "Private (RFC 1918)", "192.168/16 is private");
eq(IP.scopeOf(IP.parseIp("127.0.0.1")), "Loopback", "loopback");
eq(IP.scopeOf(IP.parseIp("169.254.1.1")), "Link-local (APIPA)", "link-local");
eq(IP.scopeOf(IP.parseIp("8.8.8.8")), "Public", "8.8.8.8 is public");

eq(IP.toBinary(IP.parseIp("192.168.1.1")), "11000000.10101000.00000001.00000001", "binary form");
eq(IP.toBinary(IP.parseIp("255.255.255.255")), "11111111.11111111.11111111.11111111", "binary all ones");
eq(IP.toBinary(0), "00000000.00000000.00000000.00000000", "binary all zeros");

/* ---------------------------------------------------------- describe */

var d = IP.describe(IP.parseIp("192.168.1.0"), 24);
eq(d.isNetworkAddress, true, "flags the network address");
eq(d.isBroadcastAddress, false, "network address is not broadcast");
var d2 = IP.describe(IP.parseIp("192.168.1.255"), 24);
eq(d2.isBroadcastAddress, true, "flags the broadcast address");

/* ---------------------------------------------------------- splitEqual */

var s = IP.splitEqual(IP.parseIp("192.168.1.0"), 24, 26);
eq(s.count, 4, "/24 splits into four /26s");
eq(s.rows[0].network, "192.168.1.0", "first /26");
eq(s.rows[1].network, "192.168.1.64", "second /26");
eq(s.rows[3].network, "192.168.1.192", "fourth /26");
eq(s.rows[3].broadcast, "192.168.1.255", "fourth /26 broadcast");
eq(IP.splitEqual(IP.parseIp("10.0.0.0"), 24, 20).error !== undefined, true, "reject shorter new prefix");

/* ---------------------------------------------------------- VLSM */

var v = IP.vlsm(IP.parseIp("192.168.1.0"), 24, [
  { name: "Sales", hosts: 100 },
  { name: "Engineering", hosts: 50 },
  { name: "Ops", hosts: 25 },
  { name: "Link", hosts: 2 }
]);

eq(v.error, undefined, "textbook VLSM allocates without error");
eq(v.rows.length, 4, "four subnets allocated");
eq(v.rows[0].name, "Sales", "largest requirement placed first");
eq(v.rows[0].network + "/" + v.rows[0].prefix, "192.168.1.0/25", "Sales gets /25");
eq(v.rows[1].network + "/" + v.rows[1].prefix, "192.168.1.128/26", "Engineering gets /26");
eq(v.rows[2].network + "/" + v.rows[2].prefix, "192.168.1.192/27", "Ops gets /27");
eq(v.rows[3].network + "/" + v.rows[3].prefix, "192.168.1.224/31", "Link gets /31");
eq(v.rows[0].lastHost, "192.168.1.126", "Sales last host");
eq(v.rows[1].broadcast, "192.168.1.191", "Engineering broadcast");
eq(v.used, 226, "addresses consumed");
eq(v.remaining, 30, "addresses left over");
eq(v.nextFree, "192.168.1.226", "next free address");

/* every allocated block must be aligned to its own size */
var misaligned = v.rows.filter(function (r) {
  return IP.parseIp(r.network) % IP.totalAddresses(r.prefix) !== 0;
});
eq(misaligned.length, 0, "every block is naturally aligned");

/* no two allocations may overlap */
var overlap = false;
for (var i = 1; i < v.rows.length; i++) {
  var prevEnd = IP.parseIp(v.rows[i - 1].network) + IP.totalAddresses(v.rows[i - 1].prefix);
  if (IP.parseIp(v.rows[i].network) < prevEnd) overlap = true;
}
eq(overlap, false, "allocations do not overlap");

/* overflow must be reported, not silently wrapped */
var over = IP.vlsm(IP.parseIp("192.168.1.0"), 24, [
  { name: "A", hosts: 200 },
  { name: "B", hosts: 200 }
]);
eq(typeof over.error, "string", "reports running out of space");

var tooBig = IP.vlsm(IP.parseIp("192.168.1.0"), 24, [{ name: "Huge", hosts: 5000 }]);
eq(typeof tooBig.error, "string", "reports a requirement larger than the block");

eq(typeof IP.vlsm(IP.parseIp("10.0.0.0"), 8, []).error, "string", "reports empty requirements");

/* base address is normalised to the network before allocating */
var vn = IP.vlsm(IP.parseIp("192.168.1.77"), 24, [{ name: "X", hosts: 10 }]);
eq(vn.rows[0].network, "192.168.1.0", "host bits in the base are masked off");

/* ---------------------------------------------------------- report */

console.log("");
if (failed.length === 0) {
  console.log("  " + passed + " assertions passed");
  process.exit(0);
} else {
  console.log("  " + passed + " passed, " + failed.length + " FAILED\n");
  failed.forEach(function (f) { console.log("  ✗ " + f + "\n"); });
  process.exit(1);
}
