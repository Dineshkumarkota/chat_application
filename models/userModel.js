const { date } = require('joi');
let db = require('../config/mysqlDB');
const { deleteFile } = require('../utils/copyFile');


const adminMessages = {
  getConversationsByAdmin: async (parentId, trx = null) => {
    const knex = trx || db;
    try {
      const result = knex('w2c_admin_messages_status as ms')
      result.leftJoin('w2c_admin_messages as msg', 'msg.thread_id', 'ms.thread_id')
      result.leftJoin('w2c_admins as adminmsg', 'adminmsg.id', 'ms.admin_id')
      result.where('ms.parent_id', parentId)
      result.select(
        'adminmsg.profile_image as profileimage',
        'adminmsg.name as name',
        'ms.parent_view_status as parent_view',
        'msg.date_created as lastUpdated',
        'msg.message as lastMessage',
        'msg.message_status as messagestatus',
      )
      return await result;
    } catch (error) {
      throw {
        errorCode: 'DB_ERROR',
        message: 'Error occurred while executing',
        detail: error.message
      };
    }
  },
};
const adminMessagesModel = {
  getMessageStatusOfParent: async (parentId, trx = null) => {
    const knex = trx != null ? trx : db;
    let result = knex('w2c_admin_messages_status')
    result.where('parent_id', parentId)
    result.select('thread_id', 'parent_id', 'parent_view_status', 'admin_id', 'admin_block', 'admin_mute', 'admin_mute_endtime');
    return await result;
  },
  getMessagesByThread: async (offset, limit, threadId, trx = null) => {
    const knex = trx != null ? trx : db;
    let result = knex('w2c_admin_messages')
    result.where('thread_id', threadId)
    result.select('message', 'date_updated', 'message_status', 'is_admin_reacted', 'admin_reaction', 'is_parent_reacted', 'parent_reaction', 'id')
    return await result;
  },
  getAdminDetails: async (adminId, trx = null) => {
    const knex = trx != null ? trx : db;
    let result = knex('w2c_admins')
    result.where('id', adminId)
    result.limit(1);
    const rows = await result;
    return rows[0];
  },
  getMessageStatusForParentAdmin: async (parentId, adminId, trx = null) => {
    const knex = trx || db;
    return await knex('w2c_admin_messages_status')
      .where({
        parent_id: parentId,
        admin_id: adminId
      })
      .select('thread_id', 'parent_id', 'parent_view_status', 'admin_id');
  },
  getTotalMessagesCount: async (threadIds, trx = null) => {
    const knex = trx || db;
    const result = knex('w2c_admin_messages')
    result.whereIn('thread_id', threadIds)
    result.count('id as total')
    return await result;
  },
  getPaginatedMessages: async (threadIds, offset, limit, trx = null) => {
    const knex = trx || db;
    const result = knex('w2c_admin_messages')
    result.select('message', 'id')
    result.whereIn('thread_id', threadIds)
    result.offset(offset)
    result.limit(limit)

    return await result
  }
}
const postMessage = {
  insertMessage: async ({ thread_id, sender_id, receiver_id, message }, trx = null) => {
    const knex = trx || db;
    let result = knex('w2c_admin_messages')
    result.insert({
      thread_id,
      sender_id,
      receiver_id,
      admin_id: receiver_id,
      parent_id: sender_id,
      message,
      message_status: 1,
      date_created: new Date(),
      date_updated: new Date()
    })
    return await result;
  },
  createMessageStatus: async ({ thread_id, parent_id, admin_id, parent_view_status, admin_view_status }, trx = null) => {
    const knex = trx || db;
    let result = knex('w2c_admin_messages_status')
    result.insert({
      thread_id,
      parent_id,
      admin_id,
      parent_view_status,
      admin_view_status,
      created_date: new Date(),
      updated_date: new Date()
    })
    return await result;
  },

  getThreadIdBetweenAdmins: async (admin1, admin2, trx = null) => {
    const knex = trx != null ? trx : db;
    let result = knex('w2c_admin_messages');

    result.where({ sender_id: admin1, receiver_id: admin2 })
    // result.orWhere({sender_id:admin2,receiver_id:admin1})
    result.select('thread_id');

    result.limit(1);

    const rows = await result;
    return rows.length ? rows[0].thread_id : null;
  },
  fileUpload: async ({ message_id, sender_id, thread_id, file_url, file_name, type, created_date, updated_date }, trx = null) => {
    const knex = trx != null ? trx : db;
    let result = knex('w2c_admin_message_files')
    result.insert({
      message_id,
      sender_id,
      thread_id,
      file_url,
      file_name,
      type,
      created_date,
      updated_date
    })
    return await result;
  },

  getLatestMessageById: async (finalMessageId, trx = null) => {
    const knex = trx != null ? trx : db;
    const result = knex('w2c_admin_message_files')
    result.where('message_id', finalMessageId)
    result.orderBy('created_date', 'desc')
    result.limit(1)
    const rows = await result;
    return rows[0];
  },
  deleteFileRecordById: async (id, trx = null) => {
    const knex = trx != null ? trx : db;
    const result = await knex('w2c_admin_message_files')
      .where('id', id)
      .del();
    return result;
  },
  getFileDataById: async (id, trx = null) => {
    let knex = trx != null ? trx : db;
    try {
      let result = knex('w2c_admin_message_files as image')
      result.select('image.message_id', 'image.file_url')
      result.where('image.id', id)
      return await result
    } catch (error) {
      throw { errorCode: 'DB_ERROR', message: 'Error occurred while executing' };
    }
  },
  update: async (id, data, trx = null) => {
    let knex = trx != null ? trx : db;
    try {
      let result = knex('w2c_admin_message_files')
      result.where('id', Number(id))
      result.update(data)
      return await result;
    } catch (error) {
      console.log('update error');
      throw { errorCode: 'DB_ERROR', message: 'Error occurred while executing' };
    }
  },

  getMessageById: async (id, trx = null) => {
    let knex = trx != null ? trx : db;
    const messageSelectFields = ["id", "sender_id", "receiver_id", "thread_id"];
    let result = knex("w2c_admin_messages")
      .where("id", id)
      .select(messageSelectFields)
      .limit(1)
    let rows = await result;
    return rows[0];
  }
}
const uploadFiles = {
  getThreadId: async (admin1, admin2, trx = null) => {
    const knex = trx != null ? trx : db;
    try {
      let result = knex('w2c_admin_messages');
      result.where({ sender_id: admin1, receiver_id: admin2 })
      result.select('thread_id');
      result.limit(1);
      const rows = await result;
      return rows.length ? rows[0].thread_id : null;
    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }

  },
  createMessage: async (updateData, trx = null) => {
    const knex = trx != null ? trx : db;
    try {
      let result = knex('w2c_admin_messages')
      result.insert(updateData)
      return await result;
    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }

  },
  saveimg: async (imgData, trx = null) => {
    try {
      const knex = trx != null ? trx : db;
      let result = knex('w2c_admin_message_files')
      result.insert(imgData)
      return await result;
    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }

  },
  getMsgById: async (id, trx = null) => {
    try {
      const knex = trx != null ? trx : db;
      let result = knex('w2c_admin_messages')
      result.where("id", id)
      result.select('id', 'sender_id', 'receiver_id', 'thread_id', 'message')
      result.limit(1)
      const row = await result;
      return row[0] || null;
    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }

  },
  getImageById: async (id, trx = null) => {
    const knex = trx != null ? trx : db;
    try {
      let result = knex('w2c_admin_message_files')
      result.where("id", id)
      result.select('id', 'file_url', 'message_id', 'type', 'file_name', "thread_id")
      result.limit(1)
      const row = await result;
      return row[0] || null;
    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }

  },
  updateMessageByText: async (id, text, trx = null) => {
    const knex = trx != null ? trx : db;
    try {
      let result = knex('w2c_admin_messages')
      result.where("id", id)
      result.update({ message: text })
      return await result;
    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }

  },
  updateImage: async (msgId, imageId, data, trx = null) => {
    const knex = trx != null ? trx : db;
    try {

      let result = knex('w2c_admin_message_files')
      result.where("id", imageId);
      result.where("message_id", msgId);
      result.update(data);
      console.log("Updating Image:", { msgId, imageId, data });
      return await result;

    } catch (error) {
      throw { errorCode: "DB_ERROR", message: "Error Occured While Execution." };
    }
  }
}
module.exports = { adminMessages, adminMessagesModel, postMessage, uploadFiles }
