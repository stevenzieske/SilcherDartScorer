export default () => ({
    port: parseInt(process.env.PORT || '3000', 10),
    mongoUri: process.env.MONGO_URI,
    adminPin: process.env.ADMIN_PIN ?? '1234',
    judgePin: process.env.JUDGE_PIN ?? '',
    backupDir: process.env.BACKUP_DIR ?? '',
});
