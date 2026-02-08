import axios from 'axios';

export interface MinerUConfig {
  token: string;
}

export class MinerUProvider {
  private baseUrl = 'https://mineru.net/api/v4';

  constructor(private config: MinerUConfig) {}

  /**
   * 提交 PDF 解析任务
   * @param filePath 本地文件路径
   */
  async parsePDF(filePath: string): Promise<string> {
    try {
      // 1. 获取上传 URL
      const fileName = filePath.split('/').pop() || 'document.pdf';
      const urlRes = await axios.post(`${this.baseUrl}/file-urls/batch`, 
        { file_names: [fileName] },
        { headers: { 'Authorization': `Bearer ${this.config.token}` } }
      );
      
      const uploadUrl = urlRes.data.data[fileName].url;
      const fileId = urlRes.data.data[fileName].file_id;

      // 2. 上传文件 (在 Zotero 中使用 fetch/Blob 替代 fs)
      // @ts-ignore
      const file = await Zotero.File.getBinaryContentsAsync(filePath);
      await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': 'application/pdf' }
      });

      // 3. 提交解析任务
      const taskRes = await axios.post(`${this.baseUrl}/extract/task`,
        { 
          file_id: fileId,
          enable_formula: true,
          enable_table: true
        },
        { headers: { 'Authorization': `Bearer ${this.config.token}` } }
      );

      return taskRes.data.task_id;
    } catch (error) {
      // @ts-ignore
      console.error('MinerU Error:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * 轮询任务状态
   */
  async checkStatus(taskId: string): Promise<any> {
    const res = await axios.get(`${this.baseUrl}/extract/task/${taskId}`, {
      headers: { 'Authorization': `Bearer ${this.config.token}` }
    });
    return res.data;
  }
}
