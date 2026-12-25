/* Packet Lab: the course manifest. ONE list of every lesson, in learning order.
 *
 * Everything that links lessons together is drawn from this file by assets/lab.js:
 * the top bar, the "☰ Course map" drawer, the prev/next links at the bottom of a lesson and the
 * chapter list on index.html. Add or upgrade a lesson here and every page follows; no nav edits.
 *
 * It is a classic script that sets a global (not JSON, not a module) because pages are opened via
 * file://, where fetch() and ES modules are blocked. Load it BEFORE lab.js:
 *     <script src="../assets/course.js"></script>
 *     <script src="../assets/lab.js"></script>
 *
 * Source of truth for the order, titles, times and prerequisites: docs/N10-008-COVERAGE.md §5.
 * Times of lessons that already have a page are the page's own estimate.
 *
 * Lesson fields
 *   id       "L03": the curriculum number (never reuse or renumber)
 *   title    short title, as in the coverage doc
 *   file     filename inside lessons/, or null while the lesson is planned
 *   minutes  estimated time (reading + hands-on); null = not estimated yet
 *   needs    ids of the lessons to do first
 *   status   "new-template" = built with docs/LESSON-TEMPLATE.md (shown as "✓ ready")
 *            "old-format"   = an older page that works but will be retrofitted
 *            "planned"      = not written yet (file must be null)
 *   summary  optional one-line description for the index card
 *   optional true for the exam track (not counted in "N of 56")
 *
 * Agents building a lesson: edit ONLY your own lesson's entry (set file, status, minutes, summary).
 */
window.PACKETLAB_COURSE = {
  parts: [
    { id: "A", title: "Part A · Foundations",
      blurb: "How any network works, from single bits to encrypted web traffic. Everything later stands on this." },
    { id: "B", title: "Part B · Building and running networks",
      blurb: "Wireless, WAN, data centers, security, operations and troubleshooting: the rest of a network engineer's job." },
    { id: "C", title: "Part C · The censor and getting through",
      blurb: "What a national firewall reads and does, and how packets get past it." },
    { id: "D", title: "Part D · Optional exam track", optional: true,
      blurb: "Only if you want the CompTIA Network+ certificate. The course itself doesn't need it." },
  ],

  chapters: [
    { id: "ch0", part: "A", number: 0, title: "Start here",
      problem: "Where can I experiment without breaking my real network, and how do I read the raw numbers machines speak?",
      lessons: [
        { id: "L00", title: "Your lab bench", file: "L00-lab-bench.html", minutes: 60, needs: [], status: "new-template",
          summary: "Two virtual computers (network namespaces) wired by a virtual cable, on your own laptop. Ping between them and capture it." },
        { id: "L01", title: "Bits, bytes, binary & hex", file: "L01-binary-hex.html", minutes: 40, needs: ["L00"], status: "new-template",
          summary: "Bit switches, hex nibbles and a byte ruler. Decode a MAC, an IP and a port from a real packet by hand." },
      ] },

    { id: "ch1", part: "A", number: 1, title: "How networks are shaped",
      problem: "How does a message get cut up and wrapped so that many different machines can carry it, and how do I watch it happen?",
      lessons: [
        { id: "L02", title: "What a network is", file: "L02-what-is-a-network.html", minutes: 60, needs: ["L00"], status: "new-template",
          summary: "Bus, ring, star and mesh you can cut with a click; PAN to WAN; client-server vs P2P; then build a real star and a 3-router mesh and watch which pings die." },
        { id: "L03", title: "Packets & layers", file: "01-packets-and-layers.html", minutes: 60, needs: ["L01"], status: "new-template",
          summary: "The 7 OSI layers and TCP/IP side by side, encapsulation you build and unwrap, and 71 real bytes of a DNS query." },
        { id: "L04", title: "Wireshark basics", file: "L04-wireshark-basics.html", minutes: 75, needs: ["L03"], status: "new-template",
          summary: "Capture and display filters, coloring rules and the three panes, in a clickable Wireshark window filled with a real capture." },
      ] },

    { id: "ch2", part: "A", number: 2, title: "The local network (layers 1–2)",
      problem: "How do machines on the same cable or switch find each other and swap bits?",
      lessons: [
        { id: "L05", title: "Cables, fiber & signals", file: "L05-cables-fiber-signals.html", minutes: 90, needs: ["L03"], status: "new-template",
          summary: "Coax, twisted pair, fiber, plugs and SFPs; baud vs bit rate, WDM colours, a T568A/B wiring puzzle, and a fake bad cable built with tc netem." },
        { id: "L06", title: "Ethernet frames & MAC addresses", file: "L06-ethernet-mac.html", minutes: 75, needs: ["L04"], status: "new-template",
          summary: "A real captured frame rebuilt from preamble to FCS, a MAC bit decoder, CSMA/CD collisions vs full duplex, and an MTU 9000 mismatch broken on purpose." },
        { id: "L07", title: "ARP: finding your neighbours", file: "L07-arp.html", minutes: 75, needs: ["L06"], status: "new-template",
          summary: "IP to MAC on a LAN: request/reply bytes, the Linux neighbour states, gratuitous/proxy ARP, NDP preview, why ARP trusts everyone." },
        { id: "L08", title: "Hubs, bridges & switches", file: "L08-switches.html", minutes: 80, needs: ["L07"], status: "new-template",
          summary: "Hub vs bridge vs switch; MAC learning, flooding and aging; a real broadcast storm (1 frame → 1,085,754 copies in 3 s); STP election, port states, BPDUs byte by byte, BPDU guard; SPAN with tc mirred; optional Cisco view." },
        { id: "L09", title: "VLANs, trunks & bonding", file: "L09-vlans.html", minutes: 80, needs: ["L08"], status: "new-template",
          summary: "One switch, many LANs: the 802.1Q tag byte by byte, access/trunk/native/voice ports, a native-VLAN mismatch broken on purpose, router-on-a-stick, port hardening, an LACP bond that survives a cut, and PoE." },
      ] },

    { id: "ch3", part: "A", number: 3, title: "IP addressing",
      problem: "How does every device get an address others can reach, when there are far fewer addresses than devices?",
      lessons: [
        { id: "L10", title: "IPv4 addresses", file: "L10-ipv4.html", minutes: 80, needs: ["L01", "L07"], status: "new-template",
          summary: "32 bits as dotted decimal, network vs host, classes and why CIDR replaced them, every special range, unicast/broadcast/multicast/anycast, the IPv4 header in real bytes; build: 4 namespaces pinged by unicast, broadcast and multicast." },
        { id: "L11", title: "Subnetting & CIDR", file: "L11-subnetting.html", minutes: 120, needs: ["L10"], status: "new-template",
          summary: "Masks in binary/dotted/CIDR, the block-size method, Class C/B subnetting, VLSM, summarization, /31 & /32, wrong-mask/gateway diagnosis; unlimited drill + VLSM designer. Two sittings." },
        { id: "L12", title: "DHCP: getting an address", file: "L12-dhcp.html", minutes: 80, needs: ["L11"], status: "new-template",
          summary: "DORA byte by byte from a real capture, options, leases and T1/T2 watched renewing and expiring, reservations, scope exhaustion, APIPA, relays, why DHCP trusts anyone (snooping, TunnelVision), what DHCP reveals, DHCPv6 preview; optional Cisco view." },
        { id: "L13", title: "IPv6", file: "L13-ipv6.html", minutes: 100, needs: ["L11", "L12"], status: "new-template",
          summary: "128-bit addresses with a shortener/classifier, every address type, the header and extension headers in real bytes, SLAAC/EUI-64/privacy, NDP and DAD, RA flags + DHCPv6, migration and NAT64, RA Guard; build: dual-stack namespaces with a rogue RA, and a VPN that leaks over IPv6 until a kill-switch." },
        { id: "L14", title: "NAT & PAT", file: "L14-nat.html", minutes: 80, needs: ["L11"], status: "new-template",
          summary: "Why NAT exists, static/dynamic/PAT, inside/outside names, live conntrack, a rootless nft masquerade router captured on both sides, PAT port collisions, port-forwarding, proof that NAT is not a firewall; CGNAT, hole punching, NAT64, ALGs; optional Cisco view." },
      ] },

    { id: "ch4", part: "A", number: 4, title: "Routing",
      problem: "How does a packet find its way across thousands of networks that nobody controls alone?",
      lessons: [
        { id: "L15", title: "How a router decides", file: "L15-routing.html", minutes: 110, needs: ["L14"], status: "new-template",
          summary: "The routing process hop by hop (longest-prefix match, next hop, ARP, TTL−1, checksum), connected/static/default routes, AD vs metric, loops, missing and asymmetric routes; policy routing, how VPN clients rewrite routes, rp_filter. Build: 3 routers + 2 LANs broken five ways." },
        { id: "L16", title: "ICMP, ping, traceroute & MTU", file: "L16-icmp-mtu.html", minutes: 95, needs: ["L15"], status: "new-template",
          summary: "ICMP/ICMPv6 types and codes, ping, traceroute modes and marks, mtr/tracepath, MTU, fragmentation, DF, PMTUD, black holes, MSS clamping, tunnel MTUs, filtered ICMP, locating a censor by TTL. Build: shrink a link, black-hole the ICMP, fix with MSS clamping." },
        { id: "L17", title: "Dynamic routing: RIP, OSPF & friends", file: "L17-dynamic-routing.html", minutes: 120, needs: ["L15"], status: "new-template",
          summary: "Rumours vs maps: RIP, OSPF (hellos, DR/BDR, LSAs, SPF, areas), IS-IS, EIGRP; four real FRR routers in a ring, cut a link and time convergence; optional Cisco view." },
        { id: "L18", title: "BGP: how the internet's networks connect", file: "L18-bgp.html", minutes: 110, needs: ["L17"], status: "new-template",
          summary: "Autonomous systems, eBGP sessions on TCP 179, best-path selection, hijacks, leaks, withdrawals and RPKI, Iran's gateway ASes in BGP; three real FRR routers in namespaces; optional Cisco view." },
        { id: "L19", title: "Redundancy & high availability", file: "L19-redundancy-ha.html", minutes: 100, needs: ["L15"], status: "new-template",
          summary: "VRRP/HSRP/GLBP/CARP, bonding, ECMP, nines, MTBF/MTTR, RTO/RPO, power and sites, designing a VPN for availability; an FRR VRRP pair failover measured in namespaces; optional Cisco view." },
      ] },

    { id: "ch5", part: "A", number: 5, title: "Transport & services",
      problem: "How do two programs hold a reliable, private conversation over the network, and what does it still leak?",
      lessons: [
        { id: "L20", title: "TCP & UDP in depth", file: "L20-tcp-udp.html", minutes: 120, needs: ["L15"], status: "new-template",
          summary: "TCP header from a real SYN, seq/ack counting, an interactive state machine and sliding window, retransmission and congestion control; UDP; RSTs; netem 200 ms + 5% loss collapses 943 MB/s to ~50 KB/s." },
        { id: "L21", title: "Ports & everyday protocols", file: "L21-ports-protocols.html", minutes: 120, needs: ["L20"], status: "new-template",
          summary: "Port ranges and /etc/services, ~30 everyday protocols with their ports and encrypted twins (STARTTLS vs implicit TLS), FTP active vs passive; nine services in a namespace, a password sniffed from Telnet/FTP/HTTP but not SSH/TLS, HTTP on 22 and SSH on 443, port blocking with nft; port drill." },
        { id: "L22", title: "DNS in depth", file: "L22-dns.html", minutes: 110, needs: ["L21"], status: "new-template",
          summary: "The DNS tree, recursive vs iterative, caching/TTL, every record type, zones and transfers, the message byte by byte, DNSSEC and encrypted DNS; build your own zone + resolver and break it." },
        { id: "L23", title: "TLS & certificates", file: "L23-tls-certificates.html", minutes: 130, needs: ["L22"], status: "new-template",
          summary: "Keys, hashes, signatures, ECDHE and post-quantum hybrids; the TLS 1.3 handshake byte by byte; X.509 chains and trust stores; run your own CA for lab.test, break it six ways, revoke it, pin it, and decrypt your own session." },
        { id: "L24", title: "Journey to YouTube", file: "02-journey-to-youtube.html", minutes: 90, needs: ["L23"], status: "new-template",
          summary: "Every packet your computer sends to open youtube.com, DNS → TCP → TLS → video, and what each one leaks." },
        { id: "L25", title: "Proxies, load balancers & caches", file: "L25-proxies-load-balancers.html", minutes: 100, needs: ["L23"], status: "new-template",
          summary: "Forward vs reverse vs transparent proxies, what a proxy sees, CONNECT tunnels, L4/L7 load balancing with health checks and sticky sessions, TLS passthrough/termination, caches and CDNs; haproxy, nginx SNI routing, a stale cache and squid logging every site." },
      ] },

    { id: "ch6", part: "B", number: 6, title: "Wireless & WAN",
      problem: "How do networks work without cables, and across cities and providers?",
      lessons: [
        { id: "L26", title: "Wi-Fi: how radio networks work", file: "L26-wifi.html", minutes: 110, needs: ["L06", "L12"], status: "new-template",
    summary: "Bands, channels and overlap (1/6/11, 20–320 MHz bonding, DFS), 802.11 a→be, MIMO/MU-MIMO/OFDMA, CSMA/CA vs CD with hidden nodes and RTS/CTS, a real beacon byte by byte, the 4 addresses, IBSS/BSS/ESS/mesh, roaming, dBm/EIRP/RSSI with a draggable heat-map model, APs vs WLC/CAPWAP, antennas, site surveys and floors; iw/nmcli/tshark for real, plus a hostapd + mac80211_hwsim roaming lab." },
        { id: "L27", title: "Wi-Fi security & troubleshooting", file: "L27-wifi-security.html", minutes: 110, needs: ["L26"], status: "new-template",
    summary: "WEP→WPA→WPA2→WPA3/OWE and what broke each, the 4-way handshake, 802.1X/RADIUS/EAP with a real freeradius login and a rejected impostor, PMF, evil twins and rogue APs (concepts + defences), hardening myths, and a clickable troubleshooting flowchart" },
        { id: "L28", title: "WAN, cellular & provider links", file: "L28-wan.html", minutes: 95, needs: ["L15", "L20"], status: "new-template",
    summary: "Last-mile links compared (DSL, cable, fiber, leased lines, satellite, cellular), MPLS push/swap/pop, GRE/DMVPN/SD-WAN, the mobile core and where Iran filters it; build GRE, kernel MPLS, netem link profiles and a loss-based failover without sudo." },
      ] },

    { id: "ch7", part: "B", number: 7, title: "Data centers & cloud",
      problem: "How are the networks behind big websites and your VPS provider built?",
      lessons: [
        { id: "L29", title: "Data center networks & SDN", file: "L29-datacenter-sdn.html", minutes: 90, needs: ["L17", "L09"], status: "new-template",
    summary: "Three-tier vs spine-leaf, north-south vs east-west, ToR, ECMP hashing and oversubscription, VXLAN (a real captured frame) and EVPN, SDN planes and north/southbound APIs, OpenFlow, SAN (FC/FCoE/iSCSI) vs NAS, branch/on-prem/colo, IaC; an FRR 2-spine/3-leaf BGP-unnumbered EVPN fabric in namespaces with a dead and a frozen spine; optional Cisco Nexus/ACI view." },
        { id: "L30", title: "Virtualization, containers & cloud", file: "L30-virtualization-cloud.html", minutes: 100, needs: ["L29"], status: "new-template",
    summary: "Type 1 vs 2 hypervisors, VMs vs containers, vNICs/vSwitches, bridge/NAT/macvlan/ipvlan/host/pasta with a mode chooser, rootless Podman port publishing as nft DNAT, IaaS/PaaS/SaaS/DaaS and shared responsibility, public/private/hybrid/community, VPC gateways, security group vs NACL, VXLAN bytes, NFV, IaC with podman kube play; a rootless mini-VPC bench." },
      ] },

    { id: "ch8", part: "B", number: 8, title: "Securing a network",
      problem: "Who attacks a network, how, and what actually stops them?",
      lessons: [
        { id: "L31", title: "Security concepts & AAA", file: "L31-security-aaa.html", minutes: 120, needs: ["L23"], status: "new-template",
    summary: "CIA, threat/vulnerability/exploit/risk, CVE/CVSS, least privilege, defence in depth, zero trust; AAA with real RADIUS (Accept/Reject/accounting), TACACS+, Kerberos, LDAP/LDAPS, SSO, MFA/TOTP, risk matrix, SIEM" },
        { id: "L32", title: "Attacks on the network", file: "L32-attacks.html", minutes: 75, needs: ["L12", "L22", "L09"], status: "new-template",
    summary: "A defender's map of attacks by layer: DoS/DDoS and amplification, spoofing and poisoning, on-path, rogue devices, malware, social engineering, insider and environmental threats; how each is detected and which defence stops it, then real nft rate limits, per-source meters, uRPF and kernel counters in the L33 bench (defence only)." },
        { id: "L33", title: "Firewalls, IDS & hardening", file: "L33-firewalls.html", minutes: 115, needs: ["L32", "L14"], status: "new-template",
          summary: "Packet-filter vs stateful vs NGFW, ACLs (first match, implicit deny), DMZ zones, IDS/IPS and hardening; build a 3-zone nftables firewall with conntrack, trace, NFLOG and a tiny IDS/IPS, and see why a censor uses the same parts; optional Cisco view." },
        { id: "L34", title: "Remote access & VPN basics", file: "L34-remote-access-vpn.html", minutes: 110, needs: ["L23", "L14"], status: "new-template",
          summary: "Site-to-site, client-to-site and clientless VPNs; GRE vs IPsec ESP/AH (transport/tunnel, IKE, NAT-T) built and captured in namespaces; SSH -L/-R/-D/-J; split vs full tunnel; RDP/VNC/VDI; in-band vs out-of-band management; optional Cisco view." },
        { id: "L35", title: "Policies, documentation & physical security", file: "L35-policies.html", minutes: 105, needs: ["L19"], status: "new-template",
    summary: "Change management with rollback, IRP/DRP/BCP/SOPs, policies (password, AUP, BYOD, on/offboarding, DLP), physical/logical/wiring/rack diagrams, NDA/SLA/MOU/MSA/SOW, full/incremental/differential backups and cold/warm/hot sites, layered physical security, power/HVAC/fire/safety; document a lab from ip -j, baseline it in git, fail and roll back a change, test a tar/rsync restore." },
      ] },

    { id: "ch9", part: "B", number: 9, title: "Operating a network",
      problem: "How do you know a network is healthy, and keep it fast for the traffic that matters?",
      lessons: [
        { id: "L36", title: "Monitoring: metrics, logs, SNMP, NetFlow & time", file: "L36-monitoring.html", minutes: 110, needs: ["L21", "L15"], status: "new-template",
    summary: "Counters, baselines and alerts; SNMP v2c vs v3 (MIBs, OIDs, traps); syslog severities over UDP/TCP/TLS; NetFlow/IPFIX/sFlow and what a flow reveals; NTP, NTS and PTP, built for real in a rootless monitoring bench." },
        { id: "L37", title: "Performance & QoS: bandwidth, latency, shaping", file: "L37-qos-shaping.html", minutes: 100, needs: ["L20", "L36"], status: "new-template",
          summary: "Bandwidth vs throughput vs goodput, latency/jitter/loss, bufferbloat, DSCP/CoS and Linux tc (tbf, htb, police, fq_codel, cake), measured in namespaces: shape, police, fix bloat, prioritise, throttle UDP." },
      ] },

    { id: "ch10", part: "B", number: 10, title: "Troubleshooting",
      problem: "Something is broken: how do you find which layer it is and fix it, step by step?",
      lessons: [
        { id: "L38", title: "The Linux network toolkit", file: "L38-linux-toolkit.html", minutes: 75, needs: ["L22"], status: "new-template",
    summary: "One map of every tool by layer (link → address → gateway → path → port → name → app, with tcpdump as the camera): read ip addr, ss -tni, mtr, dig and tcpdump field by field, translate ifconfig/netstat/route/arp to ip/ss and Linux to Windows/IOS, know each tool's blind spot, then find 10 hidden facts in an unknown chain-bench network." },
        { id: "L39", title: "Physical faults & hardware tools", file: "L39-physical-faults.html", minutes: 75, needs: ["L05", "L36"], status: "new-template",
    summary: "Fault gallery, wiremap/TDR/OTDR and loss-budget widgets, duplex mismatch, interface counters; diagnose 5 hidden link faults in a rootless namespace closet." },
        { id: "L40", title: "Troubleshooting method & break-fix lab", file: "L40-troubleshooting-lab.html", minutes: 90, needs: ["L38"], status: "new-template",
    summary: "The 7-step method applied to ordinary faults: pick a strategy (top-down, bottom-up, divide-and-conquer, follow-the-path), tell 8 look-alike causes apart, then solve random hidden faults in the break-fix lab built on every bench." },
      ] },

    { id: "ch11", part: "C", number: 11, title: "The censor",
      problem: "What exactly does a national firewall read in your packets, and how does it block?",
      lessons: [
        { id: "L41", title: "The censor's toolbox", file: "03-censor-toolbox.html", minutes: 45, needs: ["L24", "L33"], status: "new-template",
          summary: "Eight censorship tools, in-path vs on-path boxes and IP spoofing, and why national firewalls are enterprise NGFW/DPI kit at country scale; diagnose injection and forged resets with dig and curl timings." },
        { id: "L42", title: "Build your own censor", file: "L42-build-a-censor.html", minutes: 75, needs: ["L41", "L37"], status: "new-template",
          summary: "Build a rootless censor (IP/prefix/port drops, forged resets, a lying DNS server, an SNI filter, throttling, a protocol allow-list) and diagnose each technique from the client like a measurement researcher." },
        { id: "L43", title: "Diagnose a block", file: "05-hands-on.html", minutes: 60, needs: ["L42"], status: "new-template",
          summary: "The 7-step troubleshooting method applied to a blocked site: DNS, IP, SNI, forged RST or throttling, one variable at a time, with a control twin, against L42's censor." },
        { id: "L44", title: "Fingerprints", file: "06-fingerprints.html", minutes: 50, needs: ["L23", "L43"], status: "new-template",
          summary: "JA3 vs JA4 from real ClientHellos: why Chrome's shuffling broke JA3, read JA4 in tshark from your own capture, and what a uTLS mask can't hide." },
        { id: "L45", title: "Measuring censorship safely (OONI)", file: "L45-measuring-censorship.html", minutes: 55, needs: ["L43"], status: "new-template",
          summary: "Evidence over rumour: probe vs control, OONI Web Connectivity, reading real Iran measurements with curl + jq field by field, other measurement projects, and the risks of measuring." },
      ] },

    { id: "ch12", part: "C", number: 12, title: "Getting through",
      problem: "Which changes to my packets stop the censor from reading or matching them?",
      lessons: [
        { id: "L46", title: "Evasion map", file: "04-evasion-ideas.html", minutes: 50, needs: ["L43", "L42"], status: "new-template",
          summary: "The map of chapters 12–13: seven leaks a censor reads × four kinds of fix (hide, break the parser, disguise, go around), the arms-race history behind each, and which leak every L42 bench technique reads." },
        { id: "L47", title: "Splitting packets", file: "07-crafting-packets.html", minutes: 55, needs: ["L46", "L16"], status: "new-template",
          summary: "TCP segments vs TLS records byte by byte, three censor brains and the reassembly ladder, then Wireshark gluing a real post-quantum ClientHello split 1460 + 115." },
        { id: "L48", title: "QUIC & UDP", file: "09-quic-and-udp.html", minutes: 65, needs: ["L23", "L20"], status: "new-template",
          summary: "Why QUIC's encrypted Initial still leaks the SNI: decrypt one like the GFW, decrypt your own session with a key log, then block UDP/443 with nft and watch the TCP fallback." },
        { id: "L49", title: "DoH, DoT & ECH", file: "L49-doh-dot-ech.html", minutes: 80, needs: ["L22", "L23"], status: "new-template",
          summary: "Close the two leaks HTTPS left open: DoT, DoH and DoQ for the DNS question, ECH (HPKE outer/inner ClientHello, key in the HTTPS record) for the SNI; beat L42's DNS injector, then see what the censor still sees and how it blocks by endpoint." },
        { id: "L50", title: "CDNs & domain fronting", file: "L50-cdns-fronting.html", minutes: 60, needs: ["L25", "L49"], status: "new-template",
          summary: "How CDNs answer one IP from many cities (anycast, DNS steering), terminate TLS, route by SNI then Host, cache with an origin shield, and why blocking their ranges causes collateral damage; domain fronting as history, plus a lab edge that enforces SNI = Host with 421." },
      ] },

    { id: "ch13", part: "C", number: 13, title: "Tunnels",
      problem: "How do you hide all of your traffic inside something the censor lets through?",
      lessons: [
        { id: "L51", title: "Tiny tunnel", file: "08-tiny-tunnel.html", minutes: 75, needs: ["L34", "L23", "L25"], status: "new-template",
          summary: "Proxy vs VPN, VPN types, SOCKS5/CONNECT/ssh -D byte by byte; a Python Trojan-style tunnel, then ssh -D in front of L42's censor: who sees the destination?" },
        { id: "L52", title: "VPN protocols: WireGuard, AmneziaWG, OpenVPN, IPsec", file: "L52-vpn-protocols.html", minutes: 75, needs: ["L51", "L42"], status: "new-template",
          summary: "WireGuard (148/92-byte Noise IK handshake, cryptokey routing, roaming), OpenVPN opcodes and TLS-inside, IKEv2 + ESP, GRE and AmneziaWG on the wire; build each in namespaces, capture with tshark, and see which ones L42's censor catches." },
        { id: "L53", title: "Proxy protocols: VLESS/REALITY, Xray, sing-box", file: "L53-proxy-protocols.html", minutes: 75, needs: ["L52", "L44"], status: "new-template",
    summary: "Shadowsocks, VMess, Trojan, VLESS, Vision and REALITY byte by byte from real Xray/sing-box captures: first bytes, borrowed handshakes, TLS-in-TLS sizes, and what every design still leaks" },
      ] },

    { id: "ch14", part: "C", number: 14, title: "Both sides",
      problem: "How do you judge a bypass design the way a censor would, and keep researching on your own?",
      lessons: [
        { id: "L54", title: "Capstone", file: "10-capstone.html", minutes: 75, needs: ["L53"], status: "new-template",
    summary: "Ties the course together: L46's leak map with a tour, the 2021 'too random' rule (popcount visualizer, lab 08), TLS-in-TLS shape and active probing; a design worksheet that scores 9 tunnel families against 7 leaks × L42's 9 techniques; a 12-question cross-course review; lab 08's first packets observed through L42's allow-list." },
        { id: "L55", title: "Research method", file: "L55-research-method.html", minutes: 45, needs: ["L54", "L45"], status: "new-template",
    summary: "Design a careful censorship study (hypotheses, controls, repeats, validity threats, notebook, personal risk), then map a measurement lab to it and run a blind, pre-registered experiment against the lab censor." },
      ] },

    { id: "exam", part: "D", number: null, title: "Exam track",
      problem: "Want the certificate? Tick off every N10-009 objective (N10-008 is retired) and practise mixed questions.",
      lessons: [
        { id: "L56", title: "Exam track: Network+ objective checklist & mixed review", file: "L56-exam.html", minutes: 120, needs: [], status: "new-template", optional: true,
    summary: "Every N10-009 objective mapped to its lessons with honest covered/partial/gap status and weighted confidence ticks; 62 new questions, a 20-question practice exam scored per domain, and four PBQ-style tasks." },
      ] },
  ],
};
