export const metadata = {
  title: 'Privacy Policy | MG&CO Dashboard',
  description: 'Privacy Policy for MG&CO Dashboard',
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#030303] text-white px-4 py-16 md:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-black tracking-tight mb-2">Privacy Policy</h1>
        <p className="text-neutral-500 text-sm mb-10">Last updated: April 14, 2026</p>

        <div className="space-y-8 text-neutral-300 text-sm leading-relaxed">

          <section>
            <h2 className="text-base font-semibold text-white mb-2">1. Introduction</h2>
            <p>
              MG&CO Dashboard ("we", "us", or "our") is committed to protecting your personal information. This Privacy Policy explains what data we collect, how we use it, and the choices you have regarding your information when you use our platform at mgcodashboard.com.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">2. Information We Collect</h2>
            <p className="mb-2">We collect information you provide directly and data generated through your use of the Service:</p>
            <ul className="list-disc list-inside space-y-1 text-neutral-400">
              <li><strong className="text-neutral-300">Account information:</strong> name, email address, and login credentials.</li>
              <li><strong className="text-neutral-300">Business data:</strong> call records, booking details, submissions, and other data you input.</li>
              <li><strong className="text-neutral-300">Usage data:</strong> pages visited, features used, timestamps, and browser/device information.</li>
              <li><strong className="text-neutral-300">Communications:</strong> messages or support requests sent to us.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">3. How We Use Your Information</h2>
            <ul className="list-disc list-inside space-y-1 text-neutral-400">
              <li>To provide, operate, and maintain the Service.</li>
              <li>To generate analytics, reports, and insights for your account.</li>
              <li>To communicate with you about updates, billing, or support.</li>
              <li>To detect and prevent fraud, abuse, or security issues.</li>
              <li>To comply with legal obligations.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">4. Sharing of Information</h2>
            <p>
              We do not sell your personal information. We may share data with trusted third-party service providers who assist us in operating the platform (e.g., cloud hosting, analytics), under confidentiality agreements. We may also disclose information when required by law or to protect the rights and safety of our users.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">5. Data Retention</h2>
            <p>
              We retain your data for as long as your account is active or as needed to provide the Service. You may request deletion of your account and associated data by contacting us. We may retain certain records for legal or compliance purposes after deletion.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">6. Cookies and Tracking</h2>
            <p>
              We use cookies and similar technologies to maintain sessions, remember preferences, and understand how the Service is used. You can control cookie settings through your browser, but disabling cookies may affect functionality.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">7. Google Services</h2>
            <p>
              Our platform may integrate with Google services (such as Google Calendar). When you connect a Google account, we access only the data you authorize. We comply with{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:underline"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">8. Security</h2>
            <p>
              We implement industry-standard security measures to protect your data, including encrypted connections (HTTPS) and access controls. However, no method of transmission over the internet is 100% secure, and we cannot guarantee absolute security.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">9. Your Rights</h2>
            <p>
              Depending on your location, you may have rights to access, correct, or delete your personal data, restrict or object to processing, and data portability. To exercise any of these rights, contact us at the address below.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">10. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy periodically. Changes will be reflected with an updated date at the top of this page. Continued use of the Service after updates constitutes acceptance of the revised policy.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">11. Contact Us</h2>
            <p>
              For questions or requests regarding this Privacy Policy, please reach out to us at{' '}
              <a href="mailto:support@mgcodashboard.com" className="text-emerald-400 hover:underline">
                support@mgcodashboard.com
              </a>.
            </p>
          </section>

        </div>

        <div className="mt-12 pt-6 border-t border-white/5 text-xs text-neutral-700">
          &copy; {new Date().getFullYear()} MG&CO Dashboard. All rights reserved.
        </div>
      </div>
    </main>
  );
}
