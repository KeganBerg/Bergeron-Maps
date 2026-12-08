/**
 * The End User License Agreement's text: the attorney-review draft Kegan pasted on 2026-12-07
 * (project files legal/2026-12-07/). Copied as written, except for dashes (the copy rules) and the
 * headings in sentence case. Its last two parts, the acceptance record and the attorney's checklist,
 * are notes for us rather than terms, so they are left out: the record is what accept_eula keeps
 * (migration 20261208000000). Change EULA_VERSION in src/model/eula.ts with the text.
 */
export interface EulaSection {
  heading: string;
  paragraphs: string[];
}

export const EULA_TEXT: { intro: string[]; sections: EulaSection[] } = {
  intro: [
    'Important: This End User License Agreement (the “EULA”) governs an individual’s access to and use of the Bergeron Maps hosted mapping platform through a business customer’s white-labeled environment. It is a companion document to, and does not replace or amend, the Master White-Label Software License & SaaS Subscription Agreement (the “MSA”) between Bergeron Maps LLC and the applicable business customer (“Client”). The MSA remains the controlling agreement for the commercial relationship between Bergeron Maps and Client. This EULA does not give an End User ownership of Client Maps, Client Data, Client Branding, or Bergeron Maps’ Core Technology.',
  ],
  sections: [
    {
      heading: '1. Parties, acceptance, and scope',
      paragraphs: [
        '1.1. Parties. This EULA is between the individual accepting or using the Services (“End User,” “you,” or “your”) and Bergeron Maps LLC, a Florida limited liability company (“Bergeron Maps,” “Provider,” “we,” or “us”). The business that invited, authorized, or provided you access to the applicable white-labeled environment is the “Client.” Client is not the provider of the hosted software merely because the platform appears under Client’s branding.',
        '1.2. Acceptance. You agree to this EULA by selecting an “I Agree,” “Accept,” or equivalent control where presented. If the Services are made available through an access method that does not present an acceptance control, your use after this EULA has been clearly made available to you constitutes acceptance only to the extent permitted by applicable law. If you do not agree, do not access or use the Services and contact the Client that provided your access.',
        '1.3. Authority. If you access the Services in connection with an organization, you represent that you are authorized by Client to access the applicable environment. You agree to this EULA in your individual capacity. You do not bind Client or another organization to this EULA unless you have actual authority to accept contractual terms on that organization’s behalf and expressly indicate that you are accepting in that representative capacity. Nothing in this EULA makes you an employee, agent, or representative of Bergeron Maps. If you are under 18, you may use the Services only if a parent or guardian agrees to this EULA on your behalf.',
        '1.4. Scope. This EULA applies to your access to and use of the hosted mapping software, map-viewing interfaces, map editor features made available to you, shared maps, links, and related functionality provided by Bergeron Maps (collectively, the “Services”). Certain features may be branded, configured, limited, or administered by Client.',
        '1.5. Relationship to Client and MSA. Client determines whether you are authorized to access its environment and is responsible for its business operations, maps, content, permissions, and instructions to its users. The MSA governs the relationship between Bergeron Maps and Client. This EULA governs your individual use of the Services. It does not amend the MSA, create a subscription or payment obligation for you, or expand Bergeron Maps’ obligations to Client. If a conflict concerns the commercial relationship or allocation of responsibility between Bergeron Maps and Client, the MSA controls between those parties. As between you and Bergeron Maps, this EULA governs your access and conduct, subject to non-waivable law.',
      ],
    },
    {
      heading: '2. Limited access license',
      paragraphs: [
        '2.1. License. Subject to this EULA and the applicable access permissions established by Client, Bergeron Maps grants you a limited, personal, non-exclusive, non-transferable, revocable right to access and use the Services solely for the purpose authorized by Client and in accordance with the intended functionality and Documentation.',
        '2.2. No Ownership. You receive access rights only. You do not acquire ownership or any other proprietary interest in Bergeron Maps’ Core Technology, the Services, Client’s maps or data, or Client’s branding. All rights not expressly granted are reserved by their respective owners.',
        '2.3. Client-Controlled Access. Client may create, configure, publish, share, restrict, or remove maps and may grant, change, suspend, or revoke your access. Bergeron Maps does not determine your employment, contractor, customer, visitor, or other relationship with Client and does not decide whether you should be granted access to a particular Client environment.',
        '2.4. No Independent Distribution. You may not sublicense, resell, rent, lease, distribute, or commercially exploit the Services or provide access to another person except where Client has expressly authorized that access and the Services permit it.',
      ],
    },
    {
      heading: '3. Acceptable use and restrictions',
      paragraphs: [
        'You shall not, and shall not help or permit another person to:',
        '1. Access another user’s account, a private map, a Client environment, or any data without authorization.',
        '2. Share credentials, authentication codes, or private access links with anyone who is not authorized to receive them.',
        '3. Circumvent, disable, interfere with, or attempt to bypass authentication, access controls, subscription limits, security features, or technical restrictions.',
        '4. Reverse engineer, decompile, disassemble, translate, or attempt to discover source code, object code, underlying ideas, algorithms, data structures, or nonpublic technical information, except to the limited extent a restriction is prohibited by applicable law.',
        '5. Copy, modify, adapt, create derivative works from, extract, reproduce, or redistribute the Services or any portion of Bergeron Maps’ Core Technology except as expressly permitted by law or written authorization.',
        '6. Remove, alter, or obscure proprietary notices, copyright notices, trademarks, or other ownership notices.',
        '7. Upload or transmit malware, viruses, corrupted files, malicious code, harmful scripts, or other material intended or likely to compromise or disrupt the Services.',
        '8. Conduct security testing, penetration testing, vulnerability scanning, scraping, crawling, automated extraction, load testing, or other activity that could affect the Services without Bergeron Maps’ prior written authorization.',
        '9. Generate excessive, automated, abusive, or abnormal traffic or interfere with the availability, integrity, or performance of the Services or another user’s access.',
        '10. Use the Services to violate applicable law, infringe intellectual property or privacy rights, harass or threaten another person, or distribute information you are not authorized to share.',
        '11. Upload, publish, or share maps, images, plans, files, personal information, or other content unless you have the necessary authority and permissions from Client and any relevant rights holder.',
        '12. Misrepresent ownership of Bergeron Maps’ technology or Client’s maps, branding, or content.',
        '13. Use the Services as a real-time vehicle or person tracking system, occupancy detector, parking reservation system, emergency-dispatch tool, security-monitoring system, or sole source of truth for physical safety or operational decisions.',
        '14. Use the Services in a way that violates instructions or access restrictions communicated by Client or that materially threatens the Services, Client’s environment, or another user.',
        'Bergeron Maps may investigate suspected violations and may restrict or disable affected access, content, or functionality where reasonably necessary to protect the Services, Client environments, users, or infrastructure, subject to applicable law and the MSA.',
      ],
    },
    {
      heading: '4. Maps, content, and operational limitations',
      paragraphs: [
        '4.1. Client-Controlled Maps and Content. Maps, layouts, labels, space numbers, facility information, images, drawings, directions, and other content made available through a Client environment (“Client Content”) are created, supplied, configured, published, or controlled by Client or its authorized users. Client, not Bergeron Maps, is responsible for Client Content and decisions about its accuracy, completeness, legality, permissions, publication, and operational use.',
        '4.2. No Verification by Bergeron Maps. Bergeron Maps provides and maintains the hosted mapping software, servers, and related technical services. Except where Bergeron Maps expressly agrees otherwise in a separate writing, Bergeron Maps does not create, inspect, certify, verify, approve, or maintain the accuracy of Client Content, facility information, parking layouts, or physical conditions. Displaying, storing, or transmitting a map does not mean Bergeron Maps has reviewed or approved it.',
        '4.3. No Real-Time Tracking or Occupancy Detection. The Services are a shared mapping and spatial-reference tool. They do not track vehicles or people in real time, detect or verify parking-space occupancy, reserve or guarantee a parking space, confirm a vehicle’s physical location, monitor facility conditions, dispatch personnel, direct traffic, or provide emergency, safety, security, or operational-management services. A map, marker, label, space number, route, or other displayed item is not a real-time statement or guarantee of physical conditions, vehicle location, occupancy, availability, access, or safety.',
        '4.4. Independent Verification. You must independently verify physical conditions and follow Client’s instructions, procedures, signage, and directions. Do not rely on a map or the Services as the sole or authoritative basis for parking assignments, vehicle movement, traffic direction, access decisions, emergency response, safety decisions, or other physical operations. If map information appears inaccurate, incomplete, outdated, unsafe, or inconsistent with actual conditions or Client’s instructions, do not rely on it; follow applicable on-site instructions and notify Client through its designated channel.',
        '4.5. No Physical Services. Bergeron Maps does not park, move, retrieve, secure, take custody of, or assume responsibility for vehicles; operate or manage Client’s facility or valet operation; direct Client’s personnel, customers, visitors, pedestrians, or traffic; or supervise Client’s business operations. Your relationship with Client and any physical services Client provides are separate from the hosted software supplied by Bergeron Maps.',
      ],
    },
    {
      heading: '5. Accounts, security, and access',
      paragraphs: [
        '5.1. Account Information. You must provide accurate information when required to access the Services and keep your credentials confidential. You are responsible for activity performed through credentials assigned to you, except to the extent caused by a security failure attributable to Bergeron Maps or otherwise provided by applicable law.',
        '5.2. Security Notices. You must promptly notify Client through its designated contact if you suspect that your account, credentials, or access link has been compromised. Client is responsible for managing your authorization and may contact Bergeron Maps or its designated administrator regarding access changes.',
        '5.3. Access Changes. Client or Bergeron Maps may suspend, restrict, or revoke your access as permitted by the MSA, this EULA, or applicable law, including when your authorization ends, this EULA is materially violated, or protective action is reasonably necessary to address a security threat or protect the Services. Bergeron Maps is not responsible for Client’s decision to grant, deny, change, or revoke your access.',
        '5.4. No Guaranteed Availability. The Services may be unavailable or limited due to maintenance, updates, technical issues, security measures, third-party dependencies, or events outside Bergeron Maps’ reasonable control. Any service-level commitment made by Bergeron Maps to Client is governed by the MSA and applicable service-level schedule; it does not create a separate uptime guarantee or service-credit entitlement for you.',
      ],
    },
    {
      heading: '6. Privacy and personal information',
      paragraphs: [
        '6.1. Privacy Notice. Your use of the Services is also subject to the applicable privacy notice presented by Bergeron Maps and, where relevant, Client’s privacy notice. Those notices explain applicable data practices. This EULA does not replace either notice.',
        '6.2. Client’s Role. Client generally determines why and how personal information is collected through its environment, what map content is uploaded or shared, who receives access, and how the Services are used in Client’s operations. Client is responsible for its notices, permissions, instructions, and lawful use of personal information in Client Content, subject to applicable law.',
        '6.3. Bergeron Maps’ Role. For personal information processed on behalf of Client through the Services, Bergeron Maps’ processing obligations are governed by the MSA and the applicable Data Processing Addendum or data processing schedule. Bergeron Maps may separately process limited account, support, security, billing-contact, and service-operation information for its own legitimate business and legal purposes as described in its applicable privacy notice and subject to applicable law.',
        '6.4. Do Not Submit Sensitive Information Unless Authorized. Do not upload or disclose sensitive personal information, payment-card information, government identification numbers, health information, precise personal location information, or other regulated information unless Client has expressly authorized the use and the Services and applicable agreements permit it. Do not use the Services to publish personal information about another person without appropriate authority.',
      ],
    },
    {
      heading: '7. Intellectual property and feedback',
      paragraphs: [
        '7.1. Bergeron Maps Technology. Bergeron Maps and its licensors retain all rights, title, and interest in the Services, Core Technology, Documentation, and related intellectual property. No rights are granted except the limited access license in this EULA.',
        '7.2. Client Content. Client or its applicable licensors retain their rights in Client Content and Client Branding. Your access does not give you permission to copy, reuse, publish, or distribute Client Content outside the scope authorized by Client.',
        '7.3. Feedback. If you voluntarily provide suggestions, ideas, or feedback about the Services, Bergeron Maps may use them to improve its products without compensation or restriction, provided that this does not transfer your personal information or any Client Confidential Information or Client Content.',
        '7.4. Third-Party Components. Certain parts of the Services may be subject to third-party or open-source license terms. Those terms govern where they expressly apply and control over conflicting restrictions in this EULA with respect to the relevant component.',
      ],
    },
    {
      heading: '8. Disclaimers',
      paragraphs: [
        '8.1. Services Provided as Hosted Software. TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICES ARE PROVIDED “AS IS” AND “AS AVAILABLE.” BERGERON MAPS DISCLAIMS IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT, AND ANY WARRANTIES ARISING FROM COURSE OF DEALING OR USAGE OF TRADE, EXCEPT TO THE EXTENT A WARRANTY CANNOT LAWFULLY BE DISCLAIMED.',
        '8.2. No Accuracy or Operational Warranty. BERGERON MAPS DOES NOT WARRANT THAT CLIENT CONTENT, MAPS, LABELS, DIRECTIONS, FACILITY INFORMATION, OR OTHER USER-SUPPLIED MATERIALS ARE ACCURATE, COMPLETE, CURRENT, SAFE, OR SUITABLE FOR ANY PARTICULAR PURPOSE. BERGERON MAPS DOES NOT WARRANT THAT THE SERVICES WILL BE UNINTERRUPTED, ERROR-FREE, OR AVAILABLE AT ALL TIMES.',
        '8.3. Client Relationship. Bergeron Maps is not responsible for Client’s employment, contractor, customer, visitor, parking, valet, facility, or other physical operations, or for decisions made by Client or its End Users using or in connection with Client Content or the Services, except to the extent liability cannot be excluded under applicable law or arises from Bergeron Maps’ own express obligations.',
      ],
    },
    {
      heading: '9. Limitation of liability',
      paragraphs: [
        '9.1. Excluded Damages. TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, BERGERON MAPS SHALL NOT BE LIABLE TO YOU FOR INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, PUNITIVE, OR CONSEQUENTIAL DAMAGES, INCLUDING LOST PROFITS, LOST REVENUE, LOST DATA, LOSS OF GOODWILL, BUSINESS INTERRUPTION, OR PERSONAL OR BUSINESS DECISIONS MADE IN RELIANCE ON CLIENT CONTENT OR THE SERVICES, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.',
        '9.2. No Assumption of Client Operations. To the maximum extent permitted by law, Bergeron Maps is not responsible for injury, loss, damage, vehicle incidents, parking disputes, access decisions, operational interruptions, or other consequences arising from Client Content, physical site conditions, Client’s operations, or your or another person’s conduct in connection with the Services, except to the extent directly caused by Bergeron Maps’ own conduct or a breach of an express obligation that cannot legally be excluded.',
        '9.3. Applicable Law. Nothing in this EULA excludes or limits liability that cannot be excluded or limited under applicable law, including liability for fraud or intentional misconduct where such limitation is prohibited, or any non-waivable statutory rights you may have.',
        '9.4. Liability Cap. TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, BERGERON MAPS’ TOTAL LIABILITY TO YOU FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THIS EULA OR THE SERVICES SHALL NOT EXCEED ONE HUNDRED DOLLARS ($100). Any limitation or allocation of liability between Bergeron Maps and Client remains governed by the MSA. This cap does not waive any defense, exclusion, or limitation otherwise available under applicable law.',
      ],
    },
    {
      heading: '10. Suspension and termination',
      paragraphs: [
        '10.1. Term. This EULA applies while you access or use the Services. Your license ends automatically when your access authorization is revoked or this EULA is terminated.',
        '10.2. Suspension or Termination. Bergeron Maps may suspend or terminate your access where reasonably necessary to address a violation of this EULA, protect the Services or another user, respond to a security threat, comply with law, or act consistently with the MSA. Client may separately revoke your authorization at any time, subject to its own obligations and applicable law.',
        '10.3. Effect. When your access ends, you must stop accessing and using the Services and must not retain or use credentials, private links, or copies of Core Technology. Termination does not transfer ownership of Client Content or Core Technology. Any rights Client has to retrieve Client Data or Client Maps are governed by the MSA and are exercised by Client, not by an individual End User under this EULA.',
        '10.4. Survival. Provisions that by their nature should survive termination, including intellectual-property protections, restrictions on use, disclaimers, liability limitations, and dispute provisions, shall survive to the extent permitted by law.',
      ],
    },
    {
      heading: '11. General terms',
      paragraphs: [
        '11.1. Governing Law. This EULA is governed by the laws of the State of Florida, without regard to conflict-of-law principles, except to the extent mandatory law of your place of residence applies and cannot lawfully be displaced.',
        '11.2. Disputes and Venue. Subject to applicable law, you and Bergeron Maps consent to the exclusive jurisdiction of the state and federal courts located in Palm Beach County, Florida, for disputes arising out of or relating to this EULA. Nothing in this provision prevents a party from seeking emergency injunctive relief where reasonably necessary. Any mandatory consumer venue or dispute rights that cannot lawfully be waived remain unaffected.',
        '11.3. Severability. If any provision is held unenforceable, it shall be modified only to the minimum extent necessary where legally permitted, and the remaining provisions shall remain in effect.',
        '11.4. No Waiver. A failure to enforce a provision is not a waiver of that provision or any other right.',
        '11.5. No Employment or Agency Relationship. This EULA does not create an employment, agency, partnership, joint venture, or fiduciary relationship between you and Bergeron Maps.',
        '11.6. Entire EULA; Changes. This EULA is the entire agreement between you and Bergeron Maps concerning your individual access to and use of the Services, subject to the MSA and applicable privacy notices. Bergeron Maps may update this EULA by providing notice through the Services or another reasonable method. Where applicable law requires renewed affirmative acceptance, continued access will be conditioned on that acceptance. A change does not retroactively alter rights or liabilities arising before its effective date.',
        '11.7. Electronic Acceptance. Electronic acceptance and records of acceptance may be used to evidence your agreement to this EULA to the extent permitted by applicable law.',
        '11.8. Contact. Questions about this EULA may be directed to Bergeron Maps LLC at support@bergeronmaps.com or (802) 578-3856, or by mail at 1125 21st Street, Apt 1, West Palm Beach, FL 33407. Privacy questions may be sent to privacy@bergeronmaps.com.',
      ],
    },
  ],
};
