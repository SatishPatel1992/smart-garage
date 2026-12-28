import { useEffect } from 'react';
import MarketingLayout from '../components/marketing/MarketingLayout';

const POLICY_SECTIONS = [
  'Introduction',
  'Information We Collect',
  'How We Use Your Information',
  'Information Sharing',
  'Data Storage and Security',
  'Data Retention and Deletion',
  'Permissions Used by the Application',
  "Children's Privacy",
  'Third-Party Services',
  'Your Privacy Rights',
  'Changes to This Privacy Policy',
  'Contact Us',
];

export default function PrivacyPolicy() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Privacy Policy | Smart Garage';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <MarketingLayout>
      <main className="privacy-policy">
        <header className="privacy-hero">
          <p className="hero-kicker">Smart Garage · SPTechSolution</p>
          <h1>Privacy Policy</h1>
          <p>
            This policy explains how we collect, use, store, process, and share information when you use
            the Smart Garage application.
          </p>
          <div className="privacy-meta">
            <span><strong>Effective date</strong> December 28, 2026</span>
            <span><strong>Application</strong> Smart Garage</span>
            <span><strong>Developer</strong> SPTechSolution</span>
          </div>
        </header>

        <div className="privacy-layout">
          <nav className="privacy-toc" aria-label="Privacy policy sections">
            <h2>On this page</h2>
            <ol>
              {POLICY_SECTIONS.map((section, index) => (
                <li key={section}>
                  <a href={`#privacy-section-${index + 1}`}>{section}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="privacy-article">
            <section id="privacy-section-1">
              <h2>1. Introduction</h2>
              <p>
                SPTechSolution (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) operates the Smart Garage mobile
                application (&quot;App&quot;).
              </p>
              <p>
                We respect your privacy and are committed to protecting your personal information. This
                Privacy Policy explains how we collect, use, store, process, and share information when
                you use our application.
              </p>
              <p>By using Smart Garage, you agree to the practices described in this Privacy Policy.</p>
            </section>

            <section id="privacy-section-2">
              <h2>2. Information We Collect</h2>
              <p>Depending on the features you use, we may collect the following information:</p>

              <h3>A. Personal Information</h3>
              <ul>
                <li>Name</li>
                <li>Mobile number</li>
                <li>Email address</li>
                <li>Garage or business name</li>
                <li>Business address</li>
                <li>Account login credentials</li>
              </ul>

              <h3>B. Customer and Vehicle Information</h3>
              <p>Garage users may enter and manage:</p>
              <ul>
                <li>Customer names and contact details</li>
                <li>Vehicle registration numbers</li>
                <li>Vehicle make and model</li>
                <li>Vehicle service and maintenance history</li>
                <li>Job cards and service records</li>
                <li>Estimates and invoices</li>
                <li>Payment and transaction records</li>
              </ul>

              <h3>C. Device Information</h3>
              <p>We may collect certain technical information, including:</p>
              <ul>
                <li>Device type and model</li>
                <li>Operating system version</li>
                <li>Application version</li>
                <li>Device identifiers</li>
                <li>IP address</li>
                <li>Crash reports and diagnostic information</li>
              </ul>

              <h3>D. Photos and Files</h3>
              <p>
                If you use features that allow uploading photographs or documents, we may access the
                selected files for processing and storing garage-related records.
              </p>

              <h3>E. Payment Information</h3>
              <p>
                Subscription and payment transactions may be processed through third-party payment
                service providers.
              </p>
              <p>
                We do not intend to store complete debit card, credit card, or banking credentials on
                our servers.
              </p>
            </section>

            <section id="privacy-section-3">
              <h2>3. How We Use Your Information</h2>
              <p>We use collected information to:</p>
              <ul>
                <li>Create and manage user accounts.</li>
                <li>Provide garage management services.</li>
                <li>Manage customers and vehicle records.</li>
                <li>Generate job cards, estimates, and invoices.</li>
                <li>Process subscription payments.</li>
                <li>Provide customer support.</li>
                <li>Send important account and service notifications.</li>
                <li>Improve application performance and functionality.</li>
                <li>Detect and prevent fraud, unauthorized access, and security threats.</li>
                <li>Comply with applicable legal requirements.</li>
              </ul>
            </section>

            <section id="privacy-section-4">
              <h2>4. Information Sharing</h2>
              <p>We do not sell users&apos; personal information.</p>
              <p>We may share information with trusted third-party service providers when necessary to operate our services, including:</p>
              <ul>
                <li>Cloud hosting and database providers.</li>
                <li>Payment gateway providers.</li>
                <li>Notification and communication service providers.</li>
                <li>Analytics and crash reporting providers, if integrated.</li>
                <li>Government authorities where legally required.</li>
              </ul>
              <p>
                These providers may process information according to their respective privacy policies
                and applicable agreements.
              </p>
            </section>

            <section id="privacy-section-5">
              <h2>5. Data Storage and Security</h2>
              <p>
                We implement reasonable technical and organizational security measures to protect
                information against unauthorized access, alteration, disclosure, or destruction.
              </p>
              <p>These measures may include:</p>
              <ul>
                <li>Secure server infrastructure.</li>
                <li>Encrypted communication using HTTPS/SSL.</li>
                <li>Authentication and access controls.</li>
                <li>Database security measures.</li>
                <li>Regular monitoring and maintenance.</li>
              </ul>
              <p>However, no internet-based service can guarantee absolute security.</p>
            </section>

            <section id="privacy-section-6">
              <h2>6. Data Retention and Deletion</h2>
              <p>
                We retain information for as long as necessary to provide our services, maintain business
                records, comply with legal obligations, and resolve disputes.
              </p>
              <p>Users may request deletion of their accounts and associated personal information by contacting us.</p>
              <p>
                Certain information may be retained where required by applicable laws or legitimate
                business requirements.
              </p>
              <p>Account deletion requests can be submitted using the contact details provided below.</p>
            </section>

            <section id="privacy-section-7">
              <h2>7. Permissions Used by the Application</h2>
              <p>Depending on the features enabled, Smart Garage may request access to:</p>
              <ul>
                <li>Internet: To communicate with our servers.</li>
                <li>Camera: To capture vehicle or service-related photographs, if enabled.</li>
                <li>Photos and Media: To upload vehicle images and documents, if enabled.</li>
                <li>Notifications: To send important application updates and alerts.</li>
              </ul>
              <p>Permissions are used only for their intended application functionality.</p>
            </section>

            <section id="privacy-section-8">
              <h2>8. Children&apos;s Privacy</h2>
              <p>
                Smart Garage is designed for business users, garage owners, mechanics, and service
                professionals.
              </p>
              <p>
                Our application is not specifically designed for children, and we do not knowingly
                collect personal information directly from children.
              </p>
              <p>
                If we become aware that personal information has been collected from a child without
                appropriate authorization, we will take reasonable steps to address it.
              </p>
            </section>

            <section id="privacy-section-9">
              <h2>9. Third-Party Services</h2>
              <p>
                Our application may use third-party services to provide hosting, payment processing,
                notifications, analytics, and other functionality.
              </p>
              <p>
                Such services may have their own privacy policies. Users are encouraged to review the
                privacy policies of relevant third-party providers.
              </p>
            </section>

            <section id="privacy-section-10">
              <h2>10. Your Privacy Rights</h2>
              <p>Depending on applicable laws, you may have the right to:</p>
              <ul>
                <li>Request access to your personal information.</li>
                <li>Request correction of inaccurate information.</li>
                <li>Request deletion of your personal information.</li>
                <li>Withdraw consent where applicable.</li>
                <li>Raise concerns about how your information is processed.</li>
              </ul>
              <p>You can exercise these rights by contacting us.</p>
            </section>

            <section id="privacy-section-11">
              <h2>11. Changes to This Privacy Policy</h2>
              <p>
                We may update this Privacy Policy from time to time to reflect changes in our
                application, services, or legal requirements.
              </p>
              <p>Any updates will be published on this page with a revised effective date.</p>
            </section>

            <section id="privacy-section-12">
              <h2>12. Contact Us</h2>
              <p>For privacy-related questions, requests, or complaints, please contact:</p>
              <dl className="privacy-contact">
                <div><dt>Developer</dt><dd>SPTechSolution</dd></div>
                <div><dt>Application</dt><dd>Smart Garage</dd></div>
                <div>
                  <dt>Email</dt>
                  <dd><a href="mailto:support@sptechsolution.com">support@sptechsolution.com</a></dd>
                </div>
                <div>
                  <dt>Website</dt>
                  <dd><a href="https://autocare.sptechsolution.com">autocare.sptechsolution.com</a></dd>
                </div>
              </dl>
            </section>

            <p className="privacy-copyright">© 2026 SPTechSolution. All Rights Reserved.</p>
          </article>
        </div>
      </main>
    </MarketingLayout>
  );
}
