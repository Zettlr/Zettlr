# Security Policy

> [!caution]
> DO NOT DISCLOSE ANY POTENTIAL SECURITY-RELATED ISSUES PUBLICLY! If you believe you have found a security-critical bug in the app, study this document carefully and then send us an email containing a report that follows the guidelines in this document.

This document outlines the security policy for the Zettlr Markdown editor. In this document you will find all information pertaining to what you should do if you find a security issue, what constitutes a security issue, and how we execute a security fix. Before reporting a potential security issue, review this document carefully. Security reports that do not follow the instructions outlined in this document run the risk of being overlooked, delay a potential fix, or even further endanger the security of the application.

We take all security reports seriously and ensure that we understand them in order to produce a fix as soon as possible. By ensuring that you stick to our guidelines as closely as possible you help us keep the app and its users safe.

In addition to studying this document, we require you to also read through and acknowledge the following documents:

* [CONTRIBUTING.md](./CONTRIBUTING.md) – this helps you understand how writing code works on this repository and ensures your proof of concept and mitigation strategy align with how we maintain this code base. This is crucial to ensure that we spend as little time as possible decoding your proof and/or mitigation strategy.
* [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) – this helps you understand how we behave and communicate on this repository. The code of conduct also applies to security reports. Note especially the prohibition on using LLMs to generate communication messages (such as emails or the security report).
* ["A Note on Security" (Zettlr Docs)](https://docs.zettlr.com/en/getting-started/a-note-on-security.html) – this aligns your notion of what a security relevant issue is with our users' expectations. Zettlr allows a lot of code execution paths by design, so only a few RCE paths are actually considered vulnerabilities.

## What are Security-Related Issues?

An issue is security-related if there is a possibility that Zettlr is vulnerable to malicious actors. This includes, but is not limited to:

- Running arbitrary code on users' machines in unexpected ways.
- Exploiting logical errors in the source code to induce unwanted behaviour with potential security-related implications.
- Inadvertent disclosure ("leaking") of personal data, e.g. those covered by the European GDPR.

## What are *not* Security-Related Issues?

Some behavior of the app may look like a security-related issue, and can indeed lead to security-problems when used carelessly, but which is actually **expected behavior**. In order to function well for users, Zettlr has to strike a balance between being secure and being useful. We have outlined where users need to be careful in [our note on security in the documentation](https://docs.zettlr.com/en/getting-started/a-note-on-security.html) which we constantly update. We further refer users to the [security notes by Pandoc](https://pandoc.org/MANUAL.html#a-note-on-security), the document converter Zettlr uses under the hood to acknowledge these, too.

That being said, **do not report a security vulnerability in the following cases**:

1. If the securty-critical behavior has been properly documented in the security notes linked above. In this case, expect users to be aware of this and be able to take the necessary precautions to avoid any malicious access to their computers.
2. Arbitrary file read/write: This is intended and expected. Instead, we defer to operating systems themselves to prevent apps from accessing such files in the first place. On Linux, for example, users can peruse the Flatpak release which will lock down file access to the app properly and granularly.
3. Remote code execution: This is part of the expected functionality of Zettlr and is properly disclosed.
4. Issues that affect non-supported configurations (any operating system other than macOS, Windows, and Linux; odd hardware-configurations, etc.).

> [!tip]
> We take every security-related notification seriously, will read through them, and respond to them. If we determine that you have reported expected behavior, we will indicate that in our response to you. We expect you to exercise due diligence. Should we have strong reason to believe that your notification has been made in bad faith, we take the liberty to fully ignore your report or even take action depending on the situation. In such or similar cases, we affirm our legal right(s). Zettlr is a collaborative effort that only works if everyone works together, and we will defend this.

## Which Versions of Zettlr Receive Security-Patches?

Due to limited time and to this project being an Open Source-project, only the **latest released stable version** receives security-related patches. In other words, we will make sure that security issues will always be promptly addressed and a new version will be released as soon as possible. If a version of Zettlr is in public beta, this version will also get the same security fixes as the latest stable version.

The most recent, stable release, as well as beta releases, can always be found [here](https://github.com/Zettlr/Zettlr/releases).

Do not report security issues that only affect older versions.

> [!tip]
> Always update Zettlr to the most recent version. If any security issues surface, they will be fixed in a new update. As long as you always keep Zettlr updated, you are as safe as possible.

## Preparing a Security Report

The first step after you have found what you believe to be a security-relevant issue, you should validate this. Make sure you can reliably reproduce the issue on a commonly used operating system, and verify that this is unexpected behavior even for cautious Zettlr users.

Next, you should write up your findings in a concise report that you can send us over email. Make sure to follow the guidelines in this section to craft a report that lends itself to a prompt resolution.

Write a **concise** report that only includes the necessary information to understand the issue and nothing more. The more text you include, the slower our response will be, and the longer the app may be vulnerable. This expressedly includes LLM-written reports. LLMs tend to plaster text with headings, useless filler words, and unnecessary information. Your email will be received by experts who know the code base in and out, and can understand issues without lengthy explanations. **We require you to write your report yourself. Do not use an LLM to write it for you.** It is, of course, fine to use an LLM in understanding the issue, but you will have to understand the issue yourself before reporting, and write your report yourself. See the [code of conduct](./CODE_OF_CONDUCT.md) for more information.

In your report, you should include a brief summary (max. 500 words) that answers the most crucial questions concisely:

* *What* is the issue you discovered? Be very brief here, one sentence.
* *Who* is affected by this issue? Most issues only affect users who use a specific feature of Zettlr, and not all.
* *Which* versions are affected? Please include all relevant versions, even older ones. Also, specify precisely which supported platforms (macOS, Windows, Linux) are affected. Knowing when an issue first occurred often helps pinpoint the relevant code. Ideally, include an exact commit hash.
* *Why* do you believe it to be security-relevant? We expect you to make a case for why users of Zettlr with reasonable precautions would be susceptible to the potential attack vector.
* *Where* does the issue occur? Do not report symptoms, report causes. When you discover a specific issue, try to reason where the path of attack leads, and where the issue really occurs, taking into account our intentions when writing the app and the security guidance we provide to users. Instead of reporting the specific case you discovered, find the underlying cause and report the general issue instead.
* *How* does a hypothetical attack work? Describe concisely what preconditions need to be present for the attack to work, and how a user could trigger it. We need this information to reproduce the issue. If applicable, provide replication materials as attachments to your email.
* *How* can we fix this issue? Provide the least expensive mitigation strategy that would close the attack vector without changing the code base dramatically. More specifically, do not try to lecture us about how we should write the app in general.

Keep your email to us very brief, and include any additional information as file attachments, preferably Markdown or PDF documents – anything really that can be previewed in the email app directly and shared easily. Such file attachments are ideal for a proof of concept or a mitigation strategy, or any other information that you believe to be of importance, but not necessary to establish the issue itself.

We acknowledge that we place demands on you here, but all of these guidelines have been forged by past experiences, and we know what the best (and the worst) ways of reporting security issues are. These requirements exist to ensure we can work together as quickly as possible to solve security-relevant issues.

> [!important]
> If you find multiple issues, please send them in one email. It is easier for us to read one email carefully rather than getting multiple emails piecemeal. The reason is that we unfortunately receive a lot of spam on our publicly available email addresses, and having one instead of multiple emails reduces the chance that we accidentally throw one of them into our spam filter. Also, do not send reminders. If the disclosure window is nearing its end and you haven't heard from us, you can ping us on Discord as a reminder.

## How do I Report a Security-Problem?

Please notify us about your findings via email at <info@zettlr.com>. Ensure that your report aligns with our requirements outlined in this document. **DO NOT, UNDER ANY CIRCUMSTANCES, TALK ABOUT THIS ISSUE PUBLICLY!** We acknowledge the industry-standard 90-day-disclosure window, and aim to provide a fixed version well within this window to ensure that as many users as possible will run un-affected versions of the app before the public disclosure.

By keeping the issue hidden from public view, we have time to fix the issue. After the security fix has been released and is available to the public, we will disclose the issue. If a security-related problem is publicly known, this means that people with malicious intents can exploit the problem before we had the time to fix the issue. While this does not stop those people from discovering the issue themselves, it makes it at least harder for them.

> [!tip]
> If you notice that someone has opened a potential security-related issue publicly on the [issue tracker](https://github.com/Zettlr/Zettlr/issues), inform us as soon as possible at <info@zettlr.com> or on [Discord](https://go.zettlr.com/discord) so we can remove the issue from the tracker until the issue has been fixed!

## What Happens After a Report has been sent?

After we have been notified of the security issue, this will take priority. Once we have received the email the report will be shared among the core contributors and we discuss next steps. During this discussion, we try to answer the following questions:

1. What does the report imply? Do we concur that it is a security issue, or is it expected behavior?
2. Does the report maybe point to an underlying issue? In this case, we may turn your report into another, more general security issue to ensure we cover the most ground with our fix.
3. How high are the stakes for users of the app? If we determine the stakes are low, we will convert your report into a standard bug report.

If, after this initial discussion, we agree that your report relates to a security-related issue, we will open a security advisory on GitHub to track the progress on fixing the issue. If you have provided your GitHub handle, we will add it to the report accordingly.

> [!note]
> As a general rule, we do not issue CVE numbers for security issues. Instead, we only open GitHub Security Advisories (GHSA). Zettlr is an app and not a library, and there are no automated systems that need to be informed about the issue. The CVE process adds an additional layer of bureaucracy with very little gains.

At this point, we will get back to you and explain what our conclusion is. Our response will generally say (a) that your report is accurate and we will implement a fix; (b) that your report has pointed to an underlying issue and explain what we will fix instead; (c) that we do not believe your issue to be security-relevant and what actions we will take instead.

Please make sure you regularly check your emails. Sometimes we might need additional information to confirm the issue quickly.

> [!important]
> If you already have a tested piece of code to fix the issue, **do not create a pull request (PR)**. Instead, please send us a patch-file via email so that we can confirm the patch works. Once we confirm the code works and doesn't break anything else inadvertently, we will greenlight a pull request from you containing exactly the code changes from the patch file. We will coordinate with you to merge the minute you open it. Afterwards we will immediately start building a new release containing that PR. A PR has to be treated as a disclosure of the bug and we must minimize the time a security problem is publicly known before a fix is available.

## Information for Distributors

Are you responsible for packaging and/or distributing Zettlr via a software repository (e.g. a Linux repository) or within your company (e.g., via self-service stores for managed Windows computers)? And are you interested in staying informed when security-relevant issues occur and when to expect a release that contains a fix?

If this is the case, please join our [Discord server](https://go.zettlr.com/discord), and then send us an email. Include your Discord handle and provide proof that you are responsible for  distributing Zettlr to many people. We will then add you to a messaging list on Discord where we inform relevant stakeholders of security issues and give a heads up so that crucial hubs can be updated as soon as a fixed version is released. If you have an automated system in place that always pulls new releases as soon as they are released, this is of course not necessary.
