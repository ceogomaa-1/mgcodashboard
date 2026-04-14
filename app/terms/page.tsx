export const metadata = {
  title: 'Terms and Conditions | MG&CO Dashboard',
  description: 'Terms and Conditions for MG&CO Dashboard',
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#030303] text-white px-4 py-16 md:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-black tracking-tight mb-2">Terms and Conditions</h1>
        <p className="text-neutral-500 text-sm mb-10">Last updated: April 14, 2026</p>

        <div className="space-y-8 text-neutral-300 text-sm leading-relaxed">

          <section>
            <h2 className="text-base font-semibold text-white mb-2">1. Acceptance of Terms</h2>
            <p>
              By accessing or using MG&CO Dashboard ("the Service"), you agree to be bound by these Terms and Conditions. If you do not agree to these terms, please do not use the Service. These terms apply to all users, including clients, sales representatives, and internal team members.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">2. Description of Service</h2>
            <p>
              MG&CO Dashboard is a business automation platform that provides tools for call analytics, booking management, weekly reporting, billing, ROI tracking, and related business intelligence features. Access is granted on an invitation or subscription basis to authorized users only.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">3. User Accounts</h2>
            <p>
              You are responsible for maintaining the confidentiality of your login credentials. You agree not to share your account with any third party. You must notify us immediately of any unauthorized use of your account. We reserve the right to terminate accounts that violate these terms.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">4. Acceptable Use</h2>
            <p>
              You agree not to misuse the Service. This includes, but is not limited to: attempting to access data that does not belong to you, reverse engineering the platform, introducing malicious code, scraping data without permission, or using the platform for any unlawful purpose.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">5. Intellectual Property</h2>
            <p>
              All content, features, and functionality within the Service — including but not limited to design, text, graphics, and software — are the exclusive property of MG&CO and are protected by applicable intellectual property laws. You may not reproduce or redistribute any part of the Service without written permission.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">6. Data and Privacy</h2>
            <p>
              Your use of the Service is also governed by our Privacy Policy, which is incorporated into these Terms by reference. By using the Service, you consent to the collection and use of your data as described in that policy.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">7. Limitation of Liability</h2>
            <p>
              To the fullest extent permitted by law, MG&CO shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of or inability to use the Service. Our total liability for any claim arising from use of the Service shall not exceed the amount paid by you for the Service in the three months preceding the claim.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">8. Termination</h2>
            <p>
              We reserve the right to suspend or terminate your access to the Service at any time, with or without cause, including for violations of these Terms. Upon termination, your right to use the Service immediately ceases.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">9. Changes to Terms</h2>
            <p>
              We may update these Terms from time to time. Changes will be posted on this page with an updated date. Continued use of the Service after changes constitutes acceptance of the revised Terms.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white mb-2">10. Contact</h2>
            <p>
              If you have any questions about these Terms, please contact us at{' '}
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
