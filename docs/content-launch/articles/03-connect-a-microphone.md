---
title: "Connect a microphone and check it in Trilorah"
slug: "connect-a-microphone"
audience: "An operator setting up sermon listening"
question: "How do I select the right microphone and confirm that transcription works?"
proposed_publication_date: "2026-03-09"
schedule_note: "Planning date requested for March–July 2026; not a publication record"
status: "draft — source reviewed; microphone hardware walkthrough and visuals pending"
reviewed_on: "2026-12-22"
task_ids: [speech.configure-language, speech.configure-engine, audio.choose-input, audio.start-stop-listening, audio.troubleshoot, audio.phone-microphone]
---

# Connect a microphone and check it in Trilorah

A microphone check needs two results: sound arriving and new words appearing. The audio level checks the first. The transcript checks the second.

Test with the microphone or soundboard feed you will use during the service. A successful laptop-microphone test says little about a different input at the sound desk.

## Prepare offline speech

Stop listening and finish any voice training. Open **Settings → Audio & speech** while you have internet. Choose **Service language** for the language the preacher speaks. Check the default Bible listed underneath. You can change it in **Settings → Language**.

Trilorah checks this computer’s memory (RAM), processors, available storage and speech software. It shows one recommended download and explains why. For English, that will usually be **Moonshine Small** or **Moonshine Tiny**. **Whisper Base · Multilingual** covers the other service languages in one download.

Beside **Recommended for this computer**, check how much space is free on the drive where Trilorah stores speech models. Installation needs a little more space than the download itself. If there isn’t enough room, the message under the model tells you how much more to free up. If Trilorah can’t measure the space, you can still try the download.

Choose **Download** and wait for the size on disk to appear. If you already have a different model selected, **Download & use** switches to the recommendation when the download finishes. You can keep your current choice. Starting offline listening for the first time also downloads the selected model if needed.

Run the projector and choose **Check**. Trilorah times a recording of “Proverbs chapter three, verse five.” A result of 2× means the computer processed the sample in half its playing time. Test your own microphone in the service language next.

Open **Advanced · Other offline models** to compare a different download. Choose **Check**, then **Use** when you’re ready to switch. Choose **Remove** and confirm to free space from an unused model.

**Cloud speech** is optional. Choose **Use Deepgram** only if you want to send audio and preacher vocabulary to Deepgram for transcription. This needs internet and configured access. Usage charges may apply. Saving a key alone leaves your speech choice unchanged.

## 1. Select the input

Connect the microphone or audio interface to the computer. A soundboard feed needs to reach an input device the computer can use.

Open **Audio** beneath preview and select the device. **System default** follows the computer's choice; a named input makes your selection easier to confirm with the sound team.

In the Silver Remote, press the round **Listening** or **Mic off** control. Choose the input and check the mark beside its name. The desk uses the same selection. If you see **Resume listening**, press it when you’re ready. **Stop listening** pauses Trilorah while the room’s sound system keeps running.

If the device is missing, check its connection and microphone permissions. Select it once it appears. Changing the hardware input while listening restarts the listening path, so repeat the test after a change.

## 2. Check a sentence you have just spoken

Choose **Start listening** and speak at the level expected during the service. Try: “This is our microphone check. We will read John chapter three, verse sixteen.”

Watch for both results:

1. The audio level moves while you speak.
2. The transcript gains words from that sentence.

Old transcript text does not confirm the current input. Say a different sentence if you need to make the result obvious.

The listening control can change before the speech engine finishes starting. Read any status message. Initial setup may need microphone permission or a local speech model to finish preparing.

## 3. Check where the problem begins

**No audio level:** return to the selected device, permissions, and connection. For a soundboard feed, ask the sound operator to confirm that speech reaches the computer's input.

**Audio level, but no new words:** check the speech engine's status and configuration. A cloud provider needs its valid setup and connection; a local engine needs its model. Give it a complete sentence to process, and keep any error message when asking for help.

**New words, but the wrong words:** test with the actual speaker and audio arrangement. Check what the transcript contains before judging the scripture suggestion that follows it.

## A phone can supply the microphone

Open **Mobile → Microphone** at the top right, or choose **Audio → phone (over wi-fi)** beneath Preview. Keep the phone and computer on the same Wi-Fi network, with internet available to establish the connection.

1. Choose **connect phone** and scan the code.
2. Allow microphone access on the phone.
3. Approve the phone on the desktop with **Allow microphone**.
4. Once connected, select **Use phone audio**.

That final step selects phone audio and starts listening. Pairing alone does not complete the setup. Run the same level-and-transcript check, and keep the phone's microphone page open.

Press **Esc**, click **×** or click outside the window to close setup. Closing the window keeps a connected phone available. Choose **Cancel pairing** to stop a pending code or **Disconnect** to end a connection.

Phone audio supplies sound. The mobile presentation remote is a separate feature.

## Check a spoken reference

With **Moonshine Small** for English, Trilorah also listens for verse numbers offline. This check runs automatically. You don’t need to choose or download anything else.

Try “John chapter three, verse sixteen” on the service microphone. Once you see John 3:16, say “verse seventeen, in verse seventeen.” Look for John 3:17 in Preview. A new suggestion stays off the screen until you send it live.

Use **Stop listening** when the test is finished. If a check still fails, continue with [the microphone troubleshooting guide](13-when-trilorah-cannot-hear-you.md).
