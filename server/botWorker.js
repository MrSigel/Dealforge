const automation = require('./botAutomation');

let timer = null;

const startBotWorker = () => {
  if (timer) return;
  timer = setInterval(() => {
    try {
      automation.runQueueBatch(30);
    } catch (error) {
      console.error('Bot worker error:', error.message);
    }
  }, 1000);
};

const stopBotWorker = () => {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
};

module.exports = { startBotWorker, stopBotWorker };
